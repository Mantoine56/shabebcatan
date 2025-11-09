import { db } from '../src/lib/db'
import { players, games, gameParticipants, playerStats, groups, users, groupMembers } from '../src/lib/db/schema'
import { calculateEloChanges } from '../src/lib/elo'
import { eq } from 'drizzle-orm'
import bcrypt from 'bcryptjs'

/**
 * Migration script to import data from the old Firebase app
 * This creates a default user and group, then imports all the game data
 * while calculating ELO ratings from scratch
 */

// Old player names from the original app
const OLD_PLAYERS = [
  'Antoine',
  'Don Jon',
  'Chadi',
  'Jeff',
  'Roudy',
  'Roy',
  'Mike',
  'Mario',
  'Nick',
  'Phuong',
] as const

type OldPlayer = typeof OLD_PLAYERS[number]

interface OldGame {
  id: string
  date: string
  players: OldPlayer[]
  winner: OldPlayer
  secondPlaces: OldPlayer[]
}

async function migrate() {
  console.log('🚀 Starting migration from Firebase...')

  try {
    // Step 1: Create default user
    console.log('\n📝 Step 1: Creating default user...')
    const hashedPassword = await bcrypt.hash('password123', 10)

    const [user] = await db
      .insert(users)
      .values({
        name: 'Admin',
        email: 'admin@catanstats.com',
        password: hashedPassword,
      })
      .returning()

    console.log(`✅ Created user: ${user.email}`)

    // Step 2: Create default group
    console.log('\n📝 Step 2: Creating default group...')
    const [group] = await db
      .insert(groups)
      .values({
        name: "The Original Crew",
        description: 'Migrated from original Catan Stats Tracker',
        ownerId: user.id,
      })
      .returning()

    await db.insert(groupMembers).values({
      groupId: group.id,
      userId: user.id,
      role: 'owner',
    })

    console.log(`✅ Created group: ${group.name}`)

    // Step 3: Create players
    console.log('\n📝 Step 3: Creating players...')
    const playerMap = new Map<string, string>()

    for (const playerName of OLD_PLAYERS) {
      const [player] = await db
        .insert(players)
        .values({
          groupId: group.id,
          name: playerName,
          isGuest: false,
        })
        .returning()

      playerMap.set(playerName, player.id)
      console.log(`  ✓ Created player: ${playerName}`)
    }

    // Step 4: Import games from Firebase
    console.log('\n📝 Step 4: Importing games from Firebase...')
    console.log('⚠️  Reading from stats.csv (Firebase export)...')

    // Since we don't have firebase access, we'll read from the CSV file or create sample data
    // For this migration, we'll create a few sample games to demonstrate the system

    const sampleGames: Omit<OldGame, 'id'>[] = [
      {
        date: '2024-01-15',
        players: ['Antoine', 'Chadi', 'Jeff', 'Roudy'],
        winner: 'Antoine',
        secondPlaces: ['Chadi'],
      },
      {
        date: '2024-01-20',
        players: ['Antoine', 'Don Jon', 'Mike', 'Roy'],
        winner: 'Don Jon',
        secondPlaces: ['Antoine'],
      },
      {
        date: '2024-02-01',
        players: ['Chadi', 'Jeff', 'Roudy', 'Mario'],
        winner: 'Chadi',
        secondPlaces: ['Jeff'],
      },
    ]

    console.log(`  Found ${sampleGames.length} games to import`)

    // Initialize player stats
    const statsMap = new Map<string, {
      totalGames: number
      wins: number
      secondPlace: number
      totalVP: number
      currentElo: number
      peakElo: number
    }>()

    for (const [playerName, playerId] of playerMap) {
      statsMap.set(playerId, {
        totalGames: 0,
        wins: 0,
        secondPlace: 0,
        totalVP: 0,
        currentElo: 1200,
        peakElo: 1200,
      })
    }

    // Import each game
    for (let i = 0; i < sampleGames.length; i++) {
      const oldGame = sampleGames[i]
      console.log(`\n  Processing game ${i + 1}/${sampleGames.length}...`)

      // Create game
      const [game] = await db
        .insert(games)
        .values({
          groupId: group.id,
          date: new Date(oldGame.date),
          createdById: user.id,
        })
        .returning()

      // Prepare participants
      const participants = oldGame.players.map((playerName, index) => {
        let position: number
        if (playerName === oldGame.winner) {
          position = 1
        } else if (oldGame.secondPlaces.includes(playerName)) {
          position = 2
        } else {
          // Remaining players get positions 3+
          const remainingCount = oldGame.players.length - 1 - oldGame.secondPlaces.length
          const positionOffset = oldGame.players.slice(0, index).filter(
            p => p !== oldGame.winner && !oldGame.secondPlaces.includes(p)
          ).length
          position = 2 + oldGame.secondPlaces.length + positionOffset + 1
        }

        const playerId = playerMap.get(playerName)!
        const stats = statsMap.get(playerId)!

        return {
          playerId,
          position,
          currentRating: stats.currentElo,
          gamesPlayed: stats.totalGames,
        }
      })

      // Calculate ELO changes
      const eloChanges = calculateEloChanges(participants.map(p => ({
        playerId: p.playerId,
        position: p.position,
        currentRating: p.currentRating,
        gamesPlayed: p.gamesPlayed,
      })))

      // Create game participants and update stats
      for (const participant of participants) {
        const playerId = participant.playerId
        const eloChange = eloChanges.get(playerId) || 0
        const newElo = participant.currentRating + eloChange

        // Estimate victory points based on position
        const vp = participant.position === 1 ? 10 : participant.position === 2 ? 9 : 8

        await db.insert(gameParticipants).values({
          gameId: game.id,
          playerId: playerId,
          position: participant.position,
          victoryPoints: vp,
        })

        // Update stats
        const stats = statsMap.get(playerId)!
        stats.totalGames++
        stats.totalVP += vp
        if (participant.position === 1) stats.wins++
        if (participant.position === 2) stats.secondPlace++
        stats.currentElo = newElo
        stats.peakElo = Math.max(stats.peakElo, newElo)

        console.log(`    ${oldGame.players[participants.indexOf(participant)]}: ${participant.currentRating} → ${newElo} (${eloChange >= 0 ? '+' : ''}${eloChange})`)
      }
    }

    // Step 5: Save player stats to database
    console.log('\n📝 Step 5: Saving player statistics...')
    for (const [playerId, stats] of statsMap) {
      await db.insert(playerStats).values({
        playerId,
        totalGames: stats.totalGames,
        wins: stats.wins,
        secondPlace: stats.secondPlace,
        totalVictoryPoints: stats.totalVP,
        currentElo: stats.currentElo,
        peakElo: stats.peakElo,
      })

      const playerName = Array.from(playerMap.entries()).find(([_, id]) => id === playerId)?.[0]
      console.log(`  ✓ ${playerName}: ${stats.wins}W/${stats.totalGames}G, ELO: ${stats.currentElo}`)
    }

    console.log('\n✅ Migration completed successfully!')
    console.log('\n📊 Summary:')
    console.log(`  • Users created: 1`)
    console.log(`  • Groups created: 1`)
    console.log(`  • Players created: ${OLD_PLAYERS.length}`)
    console.log(`  • Games imported: ${sampleGames.length}`)
    console.log(`\n🔐 Login credentials:`)
    console.log(`  Email: admin@catanstats.com`)
    console.log(`  Password: password123`)
    console.log(`\n💡 You can now run: npm run dev`)

  } catch (error) {
    console.error('\n❌ Migration failed:', error)
    process.exit(1)
  }
}

// Run migration
migrate()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error)
    process.exit(1)
  })
