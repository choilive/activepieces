import { FindOptionsWhere, ObjectLiteral, Repository } from 'typeorm'
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity'

// PGlite reports no affected-row count on a plain update, so claims read the returned ids instead.
async function updateAndCount<T extends ObjectLiteral>({ repo, where, set }: {
    repo: Repository<T>
    where: FindOptionsWhere<T>
    set: QueryDeepPartialEntity<T>
}): Promise<number> {
    const result = await repo.createQueryBuilder().update().set(set).where(where).returning('id').execute()
    return Array.isArray(result.raw) ? result.raw.length : result.affected ?? 0
}

export const chatDb = {
    updateAndCount,
}
