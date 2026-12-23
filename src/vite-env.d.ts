/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_VIRA_API_BASE?: string;
  readonly VITE_VIRA_LINK_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
