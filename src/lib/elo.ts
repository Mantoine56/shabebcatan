/**
 * ELO Rating System for Catan Stats Tracker
 *
 * This implements a modified ELO system for multi-player games (Catan supports 3-6 players)
 * Standard K-factor: 32 for new players (< 30 games), 24 for established players
 */

const K_FACTOR_NEW = 32
const K_FACTOR_ESTABLISHED = 24
const GAMES_THRESHOLD = 30

interface PlayerResult {
  playerId: string
  position: number // 1st, 2nd, 3rd, etc.
  currentRating: number
  gamesPlayed: number
}

export function calculateEloChanges(results: PlayerResult[]): Map<string, number> {
  const changes = new Map<string, number>()
  const playerCount = results.length

  // Sort by position (1st place first)
  const sorted = [...results].sort((a, b) => a.position - b.position)

  // Calculate expected scores for each player against every other player
  for (let i = 0; i < sorted.length; i++) {
    const player = sorted[i]
    let totalExpected = 0
    let actualScore = 0

    // Calculate K-factor based on games played
    const kFactor = player.gamesPlayed < GAMES_THRESHOLD
      ? K_FACTOR_NEW
      : K_FACTOR_ESTABLISHED

    // Compare with every other player
    for (let j = 0; j < sorted.length; j++) {
      if (i === j) continue

      const opponent = sorted[j]

      // Expected score based on rating difference
      const expectedScore = 1 / (1 + Math.pow(10, (opponent.currentRating - player.currentRating) / 400))
      totalExpected += expectedScore

      // Actual score: 1 if we beat them, 0 if they beat us
      actualScore += player.position < opponent.position ? 1 : 0
    }

    // Calculate rating change
    const change = Math.round((kFactor / (playerCount - 1)) * (actualScore - totalExpected))
    changes.set(player.playerId, change)
  }

  return changes
}

export function getExpectedWinProbability(playerRating: number, opponentRating: number): number {
  return 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400))
}

export function getRatingClass(rating: number): {
  name: string
  color: string
  minRating: number
} {
  if (rating >= 1800) return { name: 'Master', color: 'text-purple-600', minRating: 1800 }
  if (rating >= 1600) return { name: 'Expert', color: 'text-blue-600', minRating: 1600 }
  if (rating >= 1400) return { name: 'Advanced', color: 'text-green-600', minRating: 1400 }
  if (rating >= 1200) return { name: 'Intermediate', color: 'text-yellow-600', minRating: 1200 }
  if (rating >= 1000) return { name: 'Beginner', color: 'text-orange-600', minRating: 1000 }
  return { name: 'Novice', color: 'text-gray-600', minRating: 0 }
}
