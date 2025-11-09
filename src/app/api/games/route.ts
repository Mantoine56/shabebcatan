import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { games, players, gameParticipants, playerStats, groupMembers } from '@/lib/db/schema'
import { eq, or } from 'drizzle-orm'
import { calculateEloChanges } from '@/lib/elo'

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { date, duration, notes, players: playerData } = await req.json()

    // Get user's group
    const userGroups = await db.query.groupMembers.findMany({
      where: eq(groupMembers.userId, session.user.id),
    })

    const groupId = userGroups[0]?.groupId
    if (!groupId) {
      return NextResponse.json({ error: 'No group found' }, { status: 400 })
    }

    // Find or create players
    const playerIds: string[] = []
    for (const playerEntry of playerData) {
      // Check if player exists
      let player = await db.query.players.findFirst({
        where: eq(players.name, playerEntry.playerName),
      })

      if (!player) {
        // Create new player
        const [newPlayer] = await db
          .insert(players)
          .values({
            groupId,
            name: playerEntry.playerName,
            isGuest: false,
          })
          .returning()

        player = newPlayer

        // Initialize stats for new player
        await db.insert(playerStats).values({
          playerId: player.id,
        })
      }

      playerIds.push(player.id)
    }

    // Create game
    const [game] = await db
      .insert(games)
      .values({
        groupId,
        date: new Date(date),
        duration,
        notes,
        createdById: session.user.id,
      })
      .returning()

    // Get current stats for ELO calculation
    const currentStats = await db.query.playerStats.findMany({
      where: or(...playerIds.map(id => eq(playerStats.playerId, id))),
    })

    const statsMap = new Map(currentStats.map(s => [s.playerId, s]))

    // Calculate ELO changes
    const eloInput = playerData.map((p: any, idx: number) => {
      const playerId = playerIds[idx]
      const stats = statsMap.get(playerId)!
      return {
        playerId,
        position: p.position,
        currentRating: stats.currentElo,
        gamesPlayed: stats.totalGames,
      }
    })

    const eloChanges = calculateEloChanges(eloInput)

    // Create game participants and update stats
    for (let i = 0; i < playerData.length; i++) {
      const playerEntry = playerData[i]
      const playerId = playerIds[i]
      const stats = statsMap.get(playerId)!
      const eloChange = eloChanges.get(playerId) || 0
      const newElo = stats.currentElo + eloChange

      // Create participant record
      await db.insert(gameParticipants).values({
        gameId: game.id,
        playerId,
        position: playerEntry.position,
        victoryPoints: playerEntry.victoryPoints,
        longestRoad: playerEntry.longestRoad || false,
        largestArmy: playerEntry.largestArmy || false,
      })

      // Update player stats
      await db
        .update(playerStats)
        .set({
          totalGames: stats.totalGames + 1,
          wins: playerEntry.position === 1 ? stats.wins + 1 : stats.wins,
          secondPlace: playerEntry.position === 2 ? stats.secondPlace + 1 : stats.secondPlace,
          thirdPlace: playerEntry.position === 3 ? stats.thirdPlace + 1 : stats.thirdPlace,
          totalVictoryPoints: stats.totalVictoryPoints + playerEntry.victoryPoints,
          longestRoadCount: playerEntry.longestRoad ? stats.longestRoadCount + 1 : stats.longestRoadCount,
          largestArmyCount: playerEntry.largestArmy ? stats.largestArmyCount + 1 : stats.largestArmyCount,
          currentElo: newElo,
          peakElo: Math.max(stats.peakElo, newElo),
          updatedAt: new Date(),
        })
        .where(eq(playerStats.playerId, playerId))
    }

    return NextResponse.json({ success: true, gameId: game.id }, { status: 201 })
  } catch (error) {
    console.error('Create game error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
