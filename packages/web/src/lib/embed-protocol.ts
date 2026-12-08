/**
 * postMessage protocol between the embedded app and the host page. Member names and
 * payload shapes are inferred from how the web app uses them; string values equal the
 * member names (not verified against any external SDK build).
 */

type EventMessage<TType, TData> = { type: TType; data: TData };

enum ActivepiecesClientEventName {
  CLIENT_INIT = 'CLIENT_INIT',
  CLIENT_ROUTE_CHANGED = 'CLIENT_ROUTE_CHANGED',
  CLIENT_AUTHENTICATION_SUCCESS = 'CLIENT_AUTHENTICATION_SUCCESS',
  CLIENT_AUTHENTICATION_FAILED = 'CLIENT_AUTHENTICATION_FAILED',
  CLIENT_CONFIGURATION_FINISHED = 'CLIENT_CONFIGURATION_FINISHED',
  CLIENT_BUILDER_HOME_BUTTON_CLICKED = 'CLIENT_BUILDER_HOME_BUTTON_CLICKED',
  CLIENT_SHOW_CONNECTION_IFRAME = 'CLIENT_SHOW_CONNECTION_IFRAME',
  CLIENT_NEW_CONNECTION_DIALOG_CLOSED = 'CLIENT_NEW_CONNECTION_DIALOG_CLOSED',
  CLIENT_CONNECTION_NAME_IS_INVALID = 'CLIENT_CONNECTION_NAME_IS_INVALID',
  CLIENT_CONNECTION_PIECE_NOT_FOUND = 'CLIENT_CONNECTION_PIECE_NOT_FOUND',
  CLIENT_SHOW_MCP_IFRAME = 'CLIENT_SHOW_MCP_IFRAME',
  CLIENT_MCP_SETTINGS_DIALOG_CLOSED = 'CLIENT_MCP_SETTINGS_DIALOG_CLOSED',
  CLIENT_MCP_OAUTH_APPROVED = 'CLIENT_MCP_OAUTH_APPROVED',
  CLIENT_MCP_OAUTH_DENIED = 'CLIENT_MCP_OAUTH_DENIED',
}

enum ActivepiecesVendorEventName {
  VENDOR_INIT = 'VENDOR_INIT',
  VENDOR_ROUTE_CHANGED = 'VENDOR_ROUTE_CHANGED',
}

const NEW_CONNECTION_QUERY_PARAMS = {
  name: 'name',
  connectionName: 'connectionName',
  randomId: 'randomId',
} as const;

type ActivepiecesClientInit = EventMessage<
  ActivepiecesClientEventName.CLIENT_INIT,
  Record<string, never>
>;
type ActivepiecesClientAuthenticationSuccess = EventMessage<
  ActivepiecesClientEventName.CLIENT_AUTHENTICATION_SUCCESS,
  Record<string, never>
>;
type ActivepiecesClientAuthenticationFailed = EventMessage<
  ActivepiecesClientEventName.CLIENT_AUTHENTICATION_FAILED,
  unknown
>;
type ActivepiecesClientConfigurationFinished = EventMessage<
  ActivepiecesClientEventName.CLIENT_CONFIGURATION_FINISHED,
  Record<string, never>
>;
type ActivepiecesClientShowConnectionIframe = EventMessage<
  ActivepiecesClientEventName.CLIENT_SHOW_CONNECTION_IFRAME,
  Record<string, never>
>;
type ActivepiecesNewConnectionDialogClosed = EventMessage<
  ActivepiecesClientEventName.CLIENT_NEW_CONNECTION_DIALOG_CLOSED,
  { connection?: { id: string; name: string } }
>;
type ActivepiecesClientConnectionNameIsInvalid = EventMessage<
  ActivepiecesClientEventName.CLIENT_CONNECTION_NAME_IS_INVALID,
  { error: string }
>;
type ActivepiecesClientConnectionPieceNotFound = EventMessage<
  ActivepiecesClientEventName.CLIENT_CONNECTION_PIECE_NOT_FOUND,
  { error: string }
>;
type ActivepiecesClientShowMcpIframe = EventMessage<
  ActivepiecesClientEventName.CLIENT_SHOW_MCP_IFRAME,
  Record<string, never>
>;
type ActivepiecesClientMcpSettingsDialogClosed = EventMessage<
  ActivepiecesClientEventName.CLIENT_MCP_SETTINGS_DIALOG_CLOSED,
  Record<string, never>
>;
type ActivepiecesClientMcpOAuthApproved = EventMessage<
  ActivepiecesClientEventName.CLIENT_MCP_OAUTH_APPROVED,
  { redirectUrl: string }
>;
type ActivepiecesClientMcpOAuthDenied = EventMessage<
  ActivepiecesClientEventName.CLIENT_MCP_OAUTH_DENIED,
  Record<string, never>
>;
type ActivepiecesVendorRouteChanged = EventMessage<
  ActivepiecesVendorEventName.VENDOR_ROUTE_CHANGED,
  { vendorRoute: string }
>;
type ActivepiecesVendorInit = EventMessage<
  ActivepiecesVendorEventName.VENDOR_INIT,
  {
    jwtToken: string;
    mode?: 'dark' | 'light' | 'system';
    locale?: string;
    initialRoute?: string;
    hideSidebar: boolean;
    hideFlowNameInBuilder?: boolean;
    disableNavigationInBuilder: boolean | 'keep_home_button_only';
    hideFolders?: boolean;
    hideTables?: boolean;
    sdkVersion?: string;
    fontUrl?: string;
    fontFamily?: string;
    hideExportAndImportFlow?: boolean;
    emitHomeButtonClickedEvent?: boolean;
    homeButtonIcon?: 'back' | 'logo';
    hideDuplicateFlow?: boolean;
    hideFlowsPageNavbar?: boolean;
    hidePageHeader?: boolean;
    hideActiveUsers?: boolean;
    hideGlobalSearch?: boolean;
    formulasDocsUrl?: string;
    hideConnectionsInBuilder?: boolean;
    hideReplaceConnection?: boolean;
    gtmContainerId?: string;
    clarityProjectId?: string;
  }
>;

export {
  ActivepiecesClientEventName,
  ActivepiecesVendorEventName,
  NEW_CONNECTION_QUERY_PARAMS,
};
export type {
  ActivepiecesClientAuthenticationFailed,
  ActivepiecesClientAuthenticationSuccess,
  ActivepiecesClientConfigurationFinished,
  ActivepiecesClientConnectionNameIsInvalid,
  ActivepiecesClientConnectionPieceNotFound,
  ActivepiecesClientInit,
  ActivepiecesClientMcpOAuthApproved,
  ActivepiecesClientMcpOAuthDenied,
  ActivepiecesClientMcpSettingsDialogClosed,
  ActivepiecesClientShowConnectionIframe,
  ActivepiecesClientShowMcpIframe,
  ActivepiecesNewConnectionDialogClosed,
  ActivepiecesVendorInit,
  ActivepiecesVendorRouteChanged,
};
