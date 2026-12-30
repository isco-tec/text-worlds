/** The build turns a font into bytes inside a file of its own. */
declare module '*.woff2' {
  const bytes: Uint8Array;
  export default bytes;
}
