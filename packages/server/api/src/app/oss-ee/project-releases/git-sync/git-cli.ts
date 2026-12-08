import { execFile } from 'node:child_process'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { ActivepiecesError, ErrorCode, tryCatch } from '@activepieces/core-utils'
import { GitRepo } from '@activepieces/shared'

const execFileAsync = promisify(execFile)
const GIT_TIMEOUT_MS = 120_000

// Always a fresh shallow checkout of the configured branch; credentials and checkout are removed afterwards.
async function withCheckout<T>({ gitRepo, fn }: WithCheckoutParams<T>): Promise<T> {
    const root = await mkdtemp(join(tmpdir(), 'ap-git-'))
    const checkoutDir = join(root, 'checkout')
    const keyPath = join(root, 'id_key')
    const knownHostsPath = join(root, 'known_hosts')
    try {
        const key = gitRepo.sshPrivateKey ?? ''
        await writeFile(keyPath, key.endsWith('\n') ? key : `${key}\n`, { mode: 0o600 })
        await chmod(keyPath, 0o600)
        const env = {
            ...process.env,
            GIT_SSH_COMMAND: `ssh -i '${keyPath}' -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile='${knownHostsPath}'`,
            GIT_TERMINAL_PROMPT: '0',
            GIT_ALLOW_PROTOCOL: 'ssh',
        }
        const git = (args: string[], cwd: string) => runGit({ args, cwd, env })
        await git(['clone', '--depth', '1', '--branch', gitRepo.branch, '--', gitRepo.remoteUrl, checkoutDir], root)
        return await fn({ dir: checkoutDir, git: (args) => git(args, checkoutDir) })
    }
    finally {
        await rm(root, { recursive: true, force: true })
    }
}

async function runGit({ args, cwd, env }: { args: string[], cwd: string, env: NodeJS.ProcessEnv }): Promise<string> {
    const { data, error } = await tryCatch(() => execFileAsync('git', args, { cwd, env, timeout: GIT_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 }))
    if (error) {
        throw new ActivepiecesError({
            code: ErrorCode.INVALID_GIT_CREDENTIALS,
            params: { message: describeGitError(error) },
        })
    }
    return data.stdout
}

function describeGitError(error: Error): string {
    const stderr = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr.trim() : ''
    return stderr.length > 0 ? stderr : error.message
}

export const gitCli = { withCheckout }

export type GitCheckout = {
    dir: string
    git: (args: string[]) => Promise<string>
}

type WithCheckoutParams<T> = {
    gitRepo: Pick<GitRepo, 'remoteUrl' | 'branch' | 'sshPrivateKey'>
    fn: (checkout: GitCheckout) => Promise<T>
}
