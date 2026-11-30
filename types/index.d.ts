export type Term = string

declare module 'claude-code' {
  interface PluginState {
    wordlight: { word: string }
  }
}

