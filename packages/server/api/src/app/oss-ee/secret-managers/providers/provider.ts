export type SecretManagerProvider = {
    checkConnection: (params: { config: unknown }) => Promise<void>
    getSecret: (params: { config: unknown, path: string }) => Promise<string>
    disconnect: (params: { config: unknown }) => Promise<void>
}
