// Lists what the go-live seed would still write. Reads only.
//   npm run seed:society:dry-run
// Needs DATABASE_URL, and a database that already has the Saint Andrew Society
// tables. NODE_ENV=production (set by the npm script) stops Payload from
// pushing the schema to that database.
import config from '@payload-config'
import { getPayload } from 'payload'

import { seedSocietyFromSnapshot } from '../seed/society-golive'

const payload = await getPayload({ config, disableOnInit: true })
const changes = await seedSocietyFromSnapshot({ payload })
for (const change of changes) payload.logger.info(`[society dry run] would ${change}`)
if (!changes.length) payload.logger.info('[society dry run] nothing to write')
process.exit(0)
