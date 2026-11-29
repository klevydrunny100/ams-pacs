/// <reference types="vite/client" />

declare module 'dicom-parser' {
  export interface DataSet {
    string: (tag: string) => string | undefined
    intString: (tag: string, index?: number) => number | undefined
    floatString: (tag: string, index?: number) => number | undefined
    uint16: (tag: string, index?: number) => number | undefined
    int16: (tag: string, index?: number) => number | undefined
    elements: Record<string, { dataOffset: number; length: number }>
    byteArray: Uint8Array
  }

  export function parseDicom(byteArray: Uint8Array): DataSet
}
