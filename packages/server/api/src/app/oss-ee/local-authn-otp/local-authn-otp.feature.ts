import { otpModule } from '../../authentication/otp/otp-module'
import { OssEeFeature } from '../oss-ee-feature'
import { localAuthnController } from './local-authn-otp.controller'

export const localAuthnOtpFeature: OssEeFeature = {
    name: 'local-authn-otp',
    register: async ({ app }) => {
        await app.register(otpModule)
        await app.register(localAuthnController, { prefix: '/v1/authn/local' })
    },
}
