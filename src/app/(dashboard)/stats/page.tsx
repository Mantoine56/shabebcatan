import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { players, playerStats, groupMembers, games, gameParticipants } from '@/lib/db/schema'
import { eq, sql, and, desc } from 'drizzle-orm'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Trophy, Award, Zap, Target } from 'lucide-react'

export default async function StatsPage() {
  const session = await auth()
  if (!session?.user) return null

  const userGroups = await db.query.groupMembers.findMany({
    where: eq(groupMembers.userId, session.user.id),
  })

  const groupId = userGroups[0]?.groupId
  if (!groupId) return <div>No group found</div>

  // Get all players with stats
  const allPlayers = await db.query.players.findMany({
    where: eq(players.groupId, groupId),
    with: {
      stats: true,
    },
  })

  const playersWithStats = allPlayers.filter(p => p.stats)

  // Calculate leaderboards
  const byWins = [...playersWithStats].sort((a, b) => (b.stats?.wins || 0) - (a.stats?.wins || 0))
  const byElo = [...playersWithStats].sort((a, b) => (b.stats?.currentElo || 0) - (a.stats?.currentElo || 0))
  const byWinRate = [...playersWithStats]
    .filter(p => (p.stats?.totalGames || 0) >= 5)
    .sort((a, b) => {
      const rateA = (a.stats?.wins || 0) / (a.stats?.totalGames || 1)
      const rateB = (b.stats?.wins || 0) / (b.stats?.totalGames || 1)
      return rateB - rateA
    })

  const byAvgVP = [...playersWithStats]
    .filter(p => (p.stats?.totalGames || 0) >= 5)
    .sort((a, b) => {
      const avgA = (a.stats?.totalVictoryPoints || 0) / (a.stats?.totalGames || 1)
      const avgB = (b.stats?.totalVictoryPoints || 0) / (b.stats?.totalGames || 1)
      return avgB - avgA
    })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Statistics</h1>
        <p className="text-muted-foreground">
          Detailed player statistics and leaderboards
        </p>
      </div>

      <Tabs defaultValue="elo" className="space-y-4">
        <TabsList>
          <TabsTrigger value="elo">ELO Rankings</TabsTrigger>
          <TabsTrigger value="wins">Total Wins</TabsTrigger>
          <TabsTrigger value="winrate">Win Rate</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
        </TabsList>

        <TabsContent value="elo" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-600" />
                ELO Leaderboard
              </CardTitle>
              <CardDescription>
                Players ranked by current ELO rating
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {byElo.map((player, index) => {
                  const stats = player.stats!
                  return (
                    <div
                      key={player.id}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-full font-bold ${
                          index === 0 ? 'bg-yellow-500 text-white' :
                          index === 1 ? 'bg-gray-400 text-white' :
                          index === 2 ? 'bg-amber-700 text-white' :
                          'bg-muted'
                        }`}>
                          {index + 1}
                        </div>
                        <div>
                          <div className="font-semibold">{player.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {stats.totalGames} games • {stats.wins} wins
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold">{stats.currentElo}</div>
                        <div className="text-xs text-muted-foreground">
                          Peak: {stats.peakElo}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="wins" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Award className="h-5 w-5 text-blue-600" />
                Total Wins Leaderboard
              </CardTitle>
              <CardDescription>
                Players with the most victories
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {byWins.map((player, index) => {
                  const stats = player.stats!
                  const winRate = stats.totalGames > 0
                    ? ((stats.wins / stats.totalGames) * 100).toFixed(1)
                    : '0.0'

                  return (
                    <div
                      key={player.id}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-full font-bold ${
                          index === 0 ? 'bg-yellow-500 text-white' :
                          index === 1 ? 'bg-gray-400 text-white' :
                          index === 2 ? 'bg-amber-700 text-white' :
                          'bg-muted'
                        }`}>
                          {index + 1}
                        </div>
                        <div>
                          <div className="font-semibold">{player.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {stats.totalGames} games • {winRate}% win rate
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold">{stats.wins}</div>
                        <div className="text-xs text-muted-foreground">Wins</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="winrate" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5 text-green-600" />
                Win Rate Leaderboard
              </CardTitle>
              <CardDescription>
                Players with the highest win percentage (min. 5 games)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {byWinRate.map((player, index) => {
                  const stats = player.stats!
                  const winRate = ((stats.wins / stats.totalGames) * 100).toFixed(1)

                  return (
                    <div
                      key={player.id}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-full font-bold ${
                          index === 0 ? 'bg-yellow-500 text-white' :
                          index === 1 ? 'bg-gray-400 text-white' :
                          index === 2 ? 'bg-amber-700 text-white' :
                          'bg-muted'
                        }`}>
                          {index + 1}
                        </div>
                        <div>
                          <div className="font-semibold">{player.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {stats.wins}W / {stats.totalGames - stats.wins}L
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold">{winRate}%</div>
                        <div className="text-xs text-muted-foreground">Win Rate</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="performance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-purple-600" />
                Average Victory Points
              </CardTitle>
              <CardDescription>
                Consistent high performers (min. 5 games)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {byAvgVP.map((player, index) => {
                  const stats = player.stats!
                  const avgVP = (stats.totalVictoryPoints / stats.totalGames).toFixed(2)

                  return (
                    <div
                      key={player.id}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-full font-bold ${
                          index === 0 ? 'bg-yellow-500 text-white' :
                          index === 1 ? 'bg-gray-400 text-white' :
                          index === 2 ? 'bg-amber-700 text-white' :
                          'bg-muted'
                        }`}>
                          {index + 1}
                        </div>
                        <div>
                          <div className="font-semibold">{player.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {stats.totalGames} games • {stats.totalVictoryPoints} total VP
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold">{avgVP}</div>
                        <div className="text-xs text-muted-foreground">Avg VP</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
