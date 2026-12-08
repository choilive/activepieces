import { isNil } from '@activepieces/core-utils'
import { FastifyBaseLogger } from 'fastify'
import nodemailer from 'nodemailer'
import { system } from '../../../helper/system/system'
import { AppSystemProp } from '../../../helper/system/system-props'

export const ossEeSmtpEmailSender = (log: FastifyBaseLogger) => ({
    isSmtpConfigured(): boolean {
        return !isNil(system.get(AppSystemProp.SMTP_HOST))
            && !isNil(system.get(AppSystemProp.SMTP_PORT))
            && !isNil(system.get(AppSystemProp.SMTP_SENDER_EMAIL))
    },
    async send({ to, subject, html }: SendParams): Promise<void> {
        const host = system.getOrThrow(AppSystemProp.SMTP_HOST)
        const port = system.getNumberOrThrow(AppSystemProp.SMTP_PORT)
        const username = system.get(AppSystemProp.SMTP_USERNAME)
        const password = system.get(AppSystemProp.SMTP_PASSWORD)
        const senderEmail = system.getOrThrow(AppSystemProp.SMTP_SENDER_EMAIL)
        const senderName = system.get(AppSystemProp.SMTP_SENDER_NAME)

        const transporter = nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            tls: {
                rejectUnauthorized: system.getBoolean(AppSystemProp.SMTP_TLS_REJECT_UNAUTHORIZED) ?? true,
            },
            ...(!isNil(username) && !isNil(password) ? { auth: { user: username, pass: password } } : {}),
        })
        await transporter.sendMail({
            from: isNil(senderName) ? senderEmail : `"${senderName}" <${senderEmail}>`,
            to,
            subject,
            html,
        })
        log.info({ subject }, '[ossEeSmtpEmailSender#send] email sent')
    },
})

type SendParams = {
    to: string
    subject: string
    html: string
}
