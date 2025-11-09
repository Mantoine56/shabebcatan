import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { games, gameParticipants, players, playerStats, groupMembers } from '@/lib/db/schema'
import { eq, desc, and, sql } from 'drizzle-orm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Trophy, Users, BarChart3, TrendingUp } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { formatDate } from '@/lib/utils'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) return null

  // Get user's groups
  const userGroups = await db.query.groupMembers.findMany({
    where: eq(groupMembers.userId, session.user.id),
    with: {
      group: true,
    },
  })

  const groupId = userGroups[0]?.groupId

  if (!groupId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <h2 className="text-2xl font-bold">Welcome to Catan Stats Tracker!</h2>
        <p className="text-muted-foreground">
          Get started by creating your first group and adding players.
        </p>
        <Button asChild>
          <Link href="/settings">Go to Settings</Link>
        </Button>
      </div>
    )
  }

  // Get stats
  const [totalGamesResult, totalPlayersResult, recentGames, topPlayers] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)` })
      .from(games)
      .where(eq(games.groupId, groupId)),

    db
      .select({ count: sql<number>`count(*)` })
      .from(players)
      .where(eq(players.groupId, groupId)),

    db.query.games.findMany({
      where: eq(games.groupId, groupId),
      orderBy: [desc(games.date)],
      limit: 5,
      with: {
        participants: {
          with: {
            player: true,
          },
          orderBy: (participants) => [participants.position],
        },
      },
    }),

    db.query.playerStats.findMany({
      with: {
        player: {
          where: eq(players.groupId, groupId),
        },
      },
      orderBy: [desc(playerStats.currentElo)],
      limit: 5,
    }),
  ])

  const totalGames = totalGamesResult[0]?.count || 0
  const totalPlayers = totalPlayersResult[0]?.count || 0
  const validTopPlayers = topPlayers.filter(p => p.player)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Overview of your Catan game statistics
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Games</CardTitle>
            <Trophy className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalGames}</div>
            <p className="text-xs text-muted-foreground">
              Games recorded
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Players</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPlayers}</div>
            <p className="text-xs text-muted-foreground">
              Active players
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Players/Game</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {totalGames > 0 ? Math.round((recentGames.reduce((acc, g) => acc + g.participants.length, 0) / Math.min(recentGames.length, 5)) * 10) / 10 : 0}
            </div>
            <p className="text-xs text-muted-foreground">
              Recent games average
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Top ELO</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {validTopPlayers[0]?.currentElo || 1200}
            </div>
            <p className="text-xs text-muted-foreground">
              {validTopPlayers[0]?.player?.name || 'No players yet'}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Games</CardTitle>
          </CardHeader>
          <CardContent>
            {recentGames.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>No games recorded yet</p>
                <Button asChild className="mt-4">
                  <Link href="/games/new">Record your first game</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {recentGames.map((game) => (
                  <div
                    key={game.id}
                    className="flex items-center justify-between border-b pb-4 last:border-0"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {game.participants[0]?.player.name} won
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(game.date)} • {game.participants.length} players
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-yellow-600" />
                      <span className="text-sm font-medium">
                        {game.participants[0]?.victoryPoints} VP
                      </span>
                    </div>
                  </div>
                ))}
                <Button asChild variant="outline" className="w-full">
                  <Link href="/games">View All Games</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Players (ELO)</CardTitle>
          </CardHeader>
          <CardContent>
            {validTopPlayers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>No players yet</p>
                <Button asChild className="mt-4">
                  <Link href="/players">Add players</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {validTopPlayers.map((playerStat, index) => (
                  <div
                    key={playerStat.playerId}
                    className="flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-bold">
                        {index + 1}
                      </div>
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={playerStat.player?.avatar || undefined} />
                        <AvatarFallback>
                          {playerStat.player?.name?.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium">
                          {playerStat.player?.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {playerStat.wins}W - {playerStat.totalGames - playerStat.wins}L
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold">{playerStat.currentElo}</p>
                      <p className="text-xs text-muted-foreground">ELO</p>
                    </div>
                  </div>
                ))}
                <Button asChild variant="outline" className="w-full">
                  <Link href="/stats">View All Stats</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
