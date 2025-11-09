import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { players, playerStats, groupMembers } from '@/lib/db/schema'
import { eq, desc } from 'drizzle-orm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Trophy, Target, TrendingUp } from 'lucide-react'
import { getRatingClass } from '@/lib/elo'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default async function PlayersPage() {
  const session = await auth()
  if (!session?.user) return null

  const userGroups = await db.query.groupMembers.findMany({
    where: eq(groupMembers.userId, session.user.id),
  })

  const groupId = userGroups[0]?.groupId
  if (!groupId) return <div>No group found</div>

  const allPlayers = await db.query.players.findMany({
    where: eq(players.groupId, groupId),
    with: {
      stats: true,
    },
  })

  // Sort by ELO
  const sortedPlayers = allPlayers
    .filter(p => p.stats)
    .sort((a, b) => (b.stats?.currentElo || 0) - (a.stats?.currentElo || 0))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Players</h1>
          <p className="text-muted-foreground">
            View all players and their statistics
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {sortedPlayers.map((player, index) => {
          const stats = player.stats!
          const winRate = stats.totalGames > 0
            ? ((stats.wins / stats.totalGames) * 100).toFixed(1)
            : '0.0'
          const avgVP = stats.totalGames > 0
            ? (stats.totalVictoryPoints / stats.totalGames).toFixed(1)
            : '0.0'
          const ratingClass = getRatingClass(stats.currentElo)

          return (
            <Card key={player.id} className="overflow-hidden">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarImage src={player.avatar || undefined} />
                    <AvatarFallback className="text-2xl">
                      {player.name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <CardTitle className="text-xl">{player.name}</CardTitle>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-sm font-semibold ${ratingClass.color}`}>
                        {ratingClass.name}
                      </span>
                      {index === 0 && (
                        <Trophy className="h-4 w-4 text-yellow-600" />
                      )}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="text-2xl font-bold">{stats.currentElo}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <TrendingUp className="h-3 w-3" />
                      ELO Rating
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-2xl font-bold">{winRate}%</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <Target className="h-3 w-3" />
                      Win Rate
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Games Played</span>
                    <span className="font-medium">{stats.totalGames}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Wins</span>
                    <span className="font-medium">{stats.wins}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">2nd Place</span>
                    <span className="font-medium">{stats.secondPlace}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Avg VP</span>
                    <span className="font-medium">{avgVP}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Peak ELO</span>
                    <span className="font-medium">{stats.peakElo}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {allPlayers.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <h3 className="text-lg font-semibold mb-2">No players yet</h3>
            <p className="text-muted-foreground mb-4">
              Add players to start tracking statistics
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
