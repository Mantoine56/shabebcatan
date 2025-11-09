import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { games, gameParticipants, groupMembers } from '@/lib/db/schema'
import { eq, desc } from 'drizzle-orm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate, formatDuration } from '@/lib/utils'
import { Trophy, Calendar, Users, Clock } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default async function GamesPage() {
  const session = await auth()
  if (!session?.user) return null

  const userGroups = await db.query.groupMembers.findMany({
    where: eq(groupMembers.userId, session.user.id),
  })

  const groupId = userGroups[0]?.groupId
  if (!groupId) return <div>No group found</div>

  const allGames = await db.query.games.findMany({
    where: eq(games.groupId, groupId),
    orderBy: [desc(games.date)],
    with: {
      participants: {
        with: {
          player: true,
        },
        orderBy: (participants) => [participants.position],
      },
    },
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Games</h1>
          <p className="text-muted-foreground">
            View all recorded games
          </p>
        </div>
        <Button asChild>
          <Link href="/games/new">Record New Game</Link>
        </Button>
      </div>

      {allGames.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Trophy className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No games yet</h3>
            <p className="text-muted-foreground mb-4">
              Start tracking your Catan games to see statistics
            </p>
            <Button asChild>
              <Link href="/games/new">Record Your First Game</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {allGames.map((game) => {
            const winner = game.participants[0]
            return (
              <Card key={game.id} className="hover:bg-accent/50 transition-colors">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <CardTitle className="flex items-center gap-2">
                        <Trophy className="h-5 w-5 text-yellow-600" />
                        {winner?.player.name} Won!
                      </CardTitle>
                      <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-4 w-4" />
                          {formatDate(game.date)}
                        </div>
                        <div className="flex items-center gap-1">
                          <Users className="h-4 w-4" />
                          {game.participants.length} players
                        </div>
                        {game.duration && (
                          <div className="flex items-center gap-1">
                            <Clock className="h-4 w-4" />
                            {formatDuration(game.duration)}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold">{winner?.victoryPoints}</div>
                      <div className="text-xs text-muted-foreground">Victory Points</div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {game.participants.map((participant, idx) => (
                      <div
                        key={participant.id}
                        className="flex items-center justify-between py-2 border-b last:border-0"
                      >
                        <div className="flex items-center gap-3">
                          <div className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            idx === 0 ? 'bg-yellow-500 text-white' :
                            idx === 1 ? 'bg-gray-400 text-white' :
                            idx === 2 ? 'bg-amber-700 text-white' :
                            'bg-muted'
                          }`}>
                            {participant.position}
                          </div>
                          <span className="font-medium">{participant.player.name}</span>
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                          <div>
                            <span className="font-semibold">{participant.victoryPoints}</span>
                            <span className="text-muted-foreground ml-1">VP</span>
                          </div>
                          {participant.longestRoad && (
                            <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded">
                              Longest Road
                            </span>
                          )}
                          {participant.largestArmy && (
                            <span className="text-xs bg-destructive/10 text-destructive px-2 py-1 rounded">
                              Largest Army
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {game.notes && (
                    <div className="mt-4 p-3 bg-muted rounded-md">
                      <p className="text-sm text-muted-foreground">{game.notes}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
