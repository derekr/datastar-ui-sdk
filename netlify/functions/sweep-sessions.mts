// Deletes sessions 30 days after their last change, so storage doesn't grow with every visitor
// who ever changed a setting. Scheduled functions run on published production deploys only.
import { sessionMaxAgeMs } from "../../src/limits.ts"
import { blobStore } from "../../src/session.ts"

export default async () => {
  const { deleted } = await blobStore().sweep(sessionMaxAgeMs)
  console.log(`Swept ${deleted} sessions`)
}

export const config = { schedule: "@daily" }
