/// <reference types="vite/client" />
declare module 'virtual:branchkit-canvas' {
  const runtime: string
  export default runtime
}
declare module 'virtual:branchkit-player' {
  const template: string
  export default template
}
declare module 'virtual:branchkit-extension' {
  const extension: import('./player/extension').PlayerExtension | undefined
  export default extension
}
