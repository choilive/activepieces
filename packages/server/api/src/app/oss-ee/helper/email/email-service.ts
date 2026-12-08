import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { OtpType, UserIdentity } from '@activepieces/shared'
import { FastifyBaseLogger } from 'fastify'
import Mustache from 'mustache'
import { domainHelper } from '../../../helper/domain-helper'
import { ossEeAppearanceHelper } from '../appearance/appearance-helper'
import { ossEeSmtpEmailSender } from './smtp-email-sender'

// Resolved from the repo root (the process cwd in dev, tests and the Docker image).
const EMAILS_DIR = path.resolve(process.cwd(), 'packages/server/api/src/assets/emails')

export const ossEeEmailService = (log: FastifyBaseLogger) => ({
    isSmtpConfigured(): boolean {
        return ossEeSmtpEmailSender(log).isSmtpConfigured()
    },
    // The subject is the rendered <title> of the template. No-op when SMTP is not configured.
    async send({ platformId, to, template, variables }: SendParams): Promise<void> {
        if (!ossEeSmtpEmailSender(log).isSmtpConfigured()) {
            return
        }
        const [branding, html, footer] = await Promise.all([
            ossEeAppearanceHelper.getBranding({ platformId, log }),
            readTemplate(template),
            readTemplate('footer'),
        ])
        const rendered = Mustache.render(html, { ...branding, ...variables }, { footer: Mustache.render(footer, {}) })
        const subject = /<title>([\s\S]*?)<\/title>/.exec(rendered)?.[1]?.trim() ?? branding.platformName
        await ossEeSmtpEmailSender(log).send({ to, subject, html: rendered })
    },
    async sendOtp({ platformId, userIdentity, otp, type }: SendOtpParams): Promise<void> {
        const to = userIdentity.email
        switch (type) {
            case OtpType.EMAIL_LOGIN:
                return ossEeEmailService(log).send({ platformId, to, template: 'login-code', variables: { code: otp } })
            case OtpType.EMAIL_VERIFICATION:
            case OtpType.PASSWORD_RESET: {
                const path = type === OtpType.EMAIL_VERIFICATION ? '/verify-email' : '/reset-password'
                const query = new URLSearchParams({ otpcode: otp, identityId: userIdentity.id })
                const setupLink = await domainHelper.getPublicUrl({ path: `${path}?${query.toString()}` })
                return ossEeEmailService(log).send({
                    platformId,
                    to,
                    template: type === OtpType.EMAIL_VERIFICATION ? 'verify-email' : 'reset-password',
                    variables: { setupLink },
                })
            }
        }
    },
})

async function readTemplate(template: string): Promise<string> {
    return readFile(path.join(EMAILS_DIR, `${template}.html`), 'utf-8')
}

type EmailTemplate = 'invitation-email' | 'project-member-added' | 'reset-password' | 'verify-email' | 'scim-user-welcome' | 'issue-created' | 'chat-notification' | 'login-code' | 'platform-deleted'

type SendParams = {
    platformId: string | null
    to: string
    template: EmailTemplate
    variables: Record<string, string | undefined>
}

type SendOtpParams = {
    platformId: string | null
    userIdentity: UserIdentity
    otp: string
    type: OtpType
}
