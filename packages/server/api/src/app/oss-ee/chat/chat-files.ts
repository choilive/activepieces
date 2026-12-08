import { isNil } from '@activepieces/core-utils'
import { FileCompression, FileType } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import { fileRepo, fileService } from '../../file/file.service'
import { filesService } from '../../file/files-service'

// Chat has no dedicated FileType: files expire with the flow-step file retention.
const CHAT_FILE_TYPE = FileType.FLOW_STEP_FILE

async function save({ platformId, projectId, data, mediaType, fileName, log }: {
    platformId: string
    projectId?: string | null
    data: Buffer
    mediaType: string
    fileName?: string
    log: FastifyBaseLogger
}): Promise<{ fileId: string, url: string }> {
    const file = await fileService(log).save({
        platformId,
        ...(isNil(projectId) ? {} : { projectId }),
        type: CHAT_FILE_TYPE,
        data,
        size: data.length,
        compression: FileCompression.NONE,
        metadata: { mediaType },
        ...(isNil(fileName) ? {} : { fileName }),
    })
    const url = await filesService.constructReadUrl({ fileId: file.id, fileType: CHAT_FILE_TYPE, platformId })
    return { fileId: file.id, url }
}

async function load({ platformId, fileId, log }: { platformId: string, fileId: string, log: FastifyBaseLogger }): Promise<LoadedChatFile | null> {
    const file = await fileRepo().findOneBy({ id: fileId, platformId })
    if (isNil(file)) {
        return null
    }
    const { data, metadata } = await fileService(log).getDataOrThrow({ fileId, projectId: file.projectId ?? undefined, type: file.type })
    return {
        name: file.fileName ?? fileId,
        mimeType: metadata?.['mediaType'] ?? 'application/octet-stream',
        data,
    }
}

export const chatFiles = { save, load }

export type LoadedChatFile = {
    name: string
    mimeType: string
    data: Buffer
}
