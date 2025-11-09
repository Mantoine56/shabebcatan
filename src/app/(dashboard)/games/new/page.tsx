'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import { Loader2, X, Plus } from 'lucide-react'

interface PlayerEntry {
  playerId: string
  playerName: string
  victoryPoints: number
  longestRoad: boolean
  largestArmy: boolean
}

export default function NewGamePage() {
  const [isLoading, setIsLoading] = useState(false)
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [duration, setDuration] = useState('')
  const [notes, setNotes] = useState('')
  const [playerEntries, setPlayerEntries] = useState<PlayerEntry[]>([])
  const router = useRouter()
  const { toast } = useToast()

  const addPlayer = () => {
    setPlayerEntries([
      ...playerEntries,
      {
        playerId: '',
        playerName: '',
        victoryPoints: 0,
        longestRoad: false,
        largestArmy: false,
      },
    ])
  }

  const removePlayer = (index: number) => {
    setPlayerEntries(playerEntries.filter((_, i) => i !== index))
  }

  const updatePlayer = (index: number, field: keyof PlayerEntry, value: any) => {
    const updated = [...playerEntries]
    updated[index] = { ...updated[index], [field]: value }
    setPlayerEntries(updated)
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setIsLoading(true)

    try {
      // Basic validation
      if (playerEntries.length < 2) {
        throw new Error('At least 2 players required')
      }

      if (playerEntries.some(p => !p.playerName || p.victoryPoints < 0)) {
        throw new Error('Please fill in all player information')
      }

      // Sort by victory points to determine positions
      const sorted = [...playerEntries].sort((a, b) => b.victoryPoints - a.victoryPoints)

      const gameData = {
        date,
        duration: duration ? parseInt(duration) : null,
        notes,
        players: sorted.map((p, index) => ({
          playerName: p.playerName,
          position: index + 1,
          victoryPoints: p.victoryPoints,
          longestRoad: p.longestRoad,
          largestArmy: p.largestArmy,
        })),
      }

      const response = await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(gameData),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to save game')
      }

      toast({
        title: 'Success!',
        description: 'Game recorded successfully',
      })

      router.push('/games')
      router.refresh()
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error instanceof Error ? error.message : 'Something went wrong',
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Record New Game</h1>
        <p className="text-muted-foreground">
          Enter the details of your latest Catan game
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Game Details</CardTitle>
            <CardDescription>When and how long did you play?</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="date">Date</Label>
                <Input
                  id="date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="duration">Duration (minutes)</Label>
                <Input
                  id="duration"
                  type="number"
                  min="0"
                  placeholder="Optional"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                placeholder="Any memorable moments or strategies?"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Players & Scores</CardTitle>
                <CardDescription>Add all players and their scores</CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addPlayer}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Player
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {playerEntries.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>No players added yet</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addPlayer}
                  className="mt-4"
                >
                  Add First Player
                </Button>
              </div>
            ) : (
              playerEntries.map((player, index) => (
                <div
                  key={index}
                  className="flex gap-4 items-start p-4 border rounded-lg"
                >
                  <div className="flex-1 grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Player Name</Label>
                      <Input
                        placeholder="Enter name"
                        value={player.playerName}
                        onChange={(e) =>
                          updatePlayer(index, 'playerName', e.target.value)
                        }
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Victory Points</Label>
                      <Input
                        type="number"
                        min="0"
                        max="20"
                        value={player.victoryPoints}
                        onChange={(e) =>
                          updatePlayer(index, 'victoryPoints', parseInt(e.target.value) || 0)
                        }
                        required
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id={`longest-road-${index}`}
                        checked={player.longestRoad}
                        onChange={(e) =>
                          updatePlayer(index, 'longestRoad', e.target.checked)
                        }
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      <Label htmlFor={`longest-road-${index}`} className="text-sm cursor-pointer">
                        Longest Road
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id={`largest-army-${index}`}
                        checked={player.largestArmy}
                        onChange={(e) =>
                          updatePlayer(index, 'largestArmy', e.target.checked)
                        }
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      <Label htmlFor={`largest-army-${index}`} className="text-sm cursor-pointer">
                        Largest Army
                      </Label>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removePlayer(index)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <div className="flex gap-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.back()}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isLoading || playerEntries.length < 2}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Game
          </Button>
        </div>
      </form>
    </div>
  )
}
