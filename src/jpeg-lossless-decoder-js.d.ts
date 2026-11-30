declare module 'jpeg-lossless-decoder-js' {
  export class Decoder {
    precision?: number
    decode(data: ArrayBuffer | ArrayBufferView): ArrayBuffer | Uint16Array | Int16Array | Uint8Array
  }
}
