// Makes a crew key and prints what to do with it. Nothing is sent anywhere.
//   npm run crew-key              -> invents a key
//   npm run crew-key -- my words  -> uses the key you give it
import { createHash, randomInt } from 'node:crypto'

const WORDS = [
  'brick', 'wheat', 'sheep', 'ore', 'wood', 'robber', 'harbour', 'settler', 'knight', 'road', 'desert', 'dice', 'island', 'port', 'trade', 'army',
  'city', 'village', 'monopoly', 'plenty', 'forest', 'hill', 'field', 'pasture', 'mountain', 'coast', 'ship', 'bridge', 'market', 'tower', 'gold', 'wool',
]
const word = () => WORDS[randomInt(WORDS.length)]
const given = process.argv.slice(2).join(' ').trim()
const key = given || `${word()}-${word()}-${word()}-${word()}-${word()}-${randomInt(1000, 10000)}`
const hash = createHash('sha256').update(key).digest('hex')

console.log(`
Crew key:      ${key}

Do these in order. The rules go first so the hash is never readable by anyone.

1. Firebase console > Authentication > Sign-in method: enable Anonymous.

2. Deploy the access rules:
       npm run deploy:rules

3. Straight away, in the Firebase console open Firestore and create the document  private/access
   with one string field (nobody can log a game between steps 2 and 3):
       tableKeyHash = ${hash}

4. Post this invite link in the group chat. One tap links a phone for good:
       https://shabebcatan.web.app/#join=${encodeURIComponent(key)}

To lock everyone out and start again, run this script again and replace tableKeyHash.
`)
