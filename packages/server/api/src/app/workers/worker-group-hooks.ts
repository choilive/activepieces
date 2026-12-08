import { hooksFactory } from '../helper/hooks-factory'
import { ossEeWorkerGroupService, WorkerGroupService } from '../oss-ee/concurrency-pools/worker-group.service'

export const workerGroupHooks = hooksFactory.create<WorkerGroupService>(ossEeWorkerGroupService)
