// @vitest-environment node
import { existsSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_PUBLIC_SUBPATHS } from './fixtures/package-surface.fixture';

/**
 * Type-checks a small strict consumer against the BUILT declarations
 * (dist/types) with `skipLibCheck: false`, as a consumer who does not skip
 * library checks would. The build must run before this test, exactly as it
 * does for the package-surface smoke tests (see the CI `test` job).
 *
 * Only diagnostics reported in the consumer files or inside this package's own
 * declarations fail the test. Errors in third-party declarations (TypeScript's
 * lib.dom, @types/google.maps, vue, ...) are intentionally ignored.
 */
const packageRoot = resolve(__dirname, '..');
const declarationsRoot = resolve(packageRoot, 'dist', 'types');
const consumerRoot = resolve(packageRoot, '.published-types-consumer');

const PACKAGE_NAME = '@gmap-vue/v3';

function consumerSubpathSource(subpath: string): string {
  const specifier =
    subpath === '.' ? PACKAGE_NAME : `${PACKAGE_NAME}/${subpath.slice(2)}`;

  return `import * as subpathExports from '${specifier}';\nexport { subpathExports };\n`;
}

const ANY_ASSERTIONS_SOURCE = `
import { inject, type ComponentCustomProperties, type InjectionKey } from 'vue';
import '${PACKAGE_NAME}';
import { $gmapApiPromiseLazy } from '${PACKAGE_NAME}/keys';
import { googleMapsApiInitializer } from '${PACKAGE_NAME}/composables';
import { PlaceAutocomplete } from '${PACKAGE_NAME}/components';
import { usePlaceAutocompletePromise } from '${PACKAGE_NAME}/composables';
import { $placeAutocompletePromise } from '${PACKAGE_NAME}/keys';
import type {
  IAutoCompleteInputVueComponentProps,
  IAutocompleteNearby,
  IPlaceAutocompleteVueComponentExpose,
  IPlaceAutocompleteVueComponentProps,
  IGmapVueElementOptions,
  ILoadPluginOptions,
  IVueProp,
} from '${PACKAGE_NAME}/interfaces';
import type {
  ISinglePluginComponentConfig,
  TGlobalGoogleObject,
  TLazyValueGetterFn,
} from '${PACKAGE_NAME}/types';

type IsAny<T> = 0 extends 1 & T ? true : false;
type Assert<T extends true> = T;
type NotAny<T> = IsAny<T> extends false ? true : false;
type Extends<A, B> = [A] extends [B] ? true : false;

// $gmapApiPromiseLazy (component property and injection key)
type LazyProperty = ComponentCustomProperties['$gmapApiPromiseLazy'];
const injectedLazy = inject($gmapApiPromiseLazy);
type InjectedLazy = NonNullable<typeof injectedLazy>;
type Lazy = TLazyValueGetterFn<TGlobalGoogleObject | undefined>;

export type LazyChecks = [
  Assert<NotAny<LazyProperty>>,
  Assert<Extends<LazyProperty, Lazy>>,
  Assert<Extends<Lazy, LazyProperty>>,
  Assert<NotAny<InjectedLazy>>,
  Assert<Extends<InjectedLazy, Lazy>>,
  Assert<NotAny<TLazyValueGetterFn<number>>>,
  Assert<Extends<TLazyValueGetterFn<number>, () => Promise<number>>>,
];

// IVueProp and ISinglePluginComponentConfig
type ElementProps = NonNullable<IGmapVueElementOptions['props']>;
type CtorArgsProps = Parameters<NonNullable<IGmapVueElementOptions['ctrArgs']>>[1];
type MappedProps = IGmapVueElementOptions['mappedProps'];

export type PropChecks = [
  Assert<NotAny<IVueProp>>,
  Assert<NotAny<ElementProps[string]>>,
  Assert<Extends<ElementProps[string], IVueProp>>,
  Assert<NotAny<CtorArgsProps[string]>>,
  Assert<Extends<CtorArgsProps[string], IVueProp | undefined>>,
  Assert<NotAny<ISinglePluginComponentConfig>>,
  Assert<NotAny<MappedProps['noBind']>>,
  Assert<Extends<MappedProps['noBind'], string[]>>,
  Assert<Extends<MappedProps['trackProperties'], Record<string, string[]>>>,
];

// IAutocompleteNearby, the value of the nearby prop of GmvAutocomplete
type NearbyProp = NonNullable<IAutoCompleteInputVueComponentProps['nearby']>;

export type NearbyChecks = [
  Assert<NotAny<IAutocompleteNearby>>,
  Assert<NotAny<NearbyProp>>,
  Assert<Extends<NearbyProp, IAutocompleteNearby>>,
  Assert<Extends<IAutocompleteNearby, NearbyProp>>,
  Assert<NotAny<IAutocompleteNearby['center']>>,
  Assert<Extends<IAutocompleteNearby['center'], google.maps.LatLng | google.maps.LatLngLiteral>>,
  Assert<Extends<google.maps.LatLngLiteral, IAutocompleteNearby['center']>>,
  Assert<Extends<IAutocompleteNearby['radius'], number>>,
];

// GmvPlaceAutocomplete: component, props, exposed promise, composable and key
type PlaceElement = google.maps.places.PlaceAutocompleteElement;
type PlaceProps = InstanceType<typeof PlaceAutocomplete>['$props'];
type PlaceSelectHandler = NonNullable<PlaceProps['onSelect']>;
type PlaceErrorHandler = NonNullable<PlaceProps['onError']>;
type PlacePromise = Promise<PlaceElement | undefined>;
type PlaceKeyPromise =
  typeof $placeAutocompletePromise extends InjectionKey<infer T> ? T : never;

export type PlaceAutocompleteChecks = [
  Assert<NotAny<typeof PlaceAutocomplete>>,
  Assert<NotAny<PlaceProps>>,
  Assert<NotAny<IPlaceAutocompleteVueComponentProps>>,
  // locationBias takes the same object as nearby, locationRestriction a rectangle
  Assert<Extends<IAutocompleteNearby, NonNullable<IPlaceAutocompleteVueComponentProps['locationBias']>>>,
  Assert<Extends<google.maps.LatLngBoundsLiteral, NonNullable<IPlaceAutocompleteVueComponentProps['locationRestriction']>>>,
  Assert<Extends<NonNullable<PlaceProps['locationBias']>, NonNullable<IPlaceAutocompleteVueComponentProps['locationBias']>>>,
  Assert<Extends<NonNullable<PlaceProps['includedRegionCodes']>, string[]>>,
  // the events are typed
  Assert<NotAny<PlaceSelectHandler>>,
  Assert<Extends<Parameters<PlaceSelectHandler>[0], google.maps.places.Place>>,
  Assert<Extends<Event, Parameters<PlaceErrorHandler>[0]>>,
  Assert<Extends<Error, Parameters<PlaceErrorHandler>[0]>>,
  // the exposed promise, the composable and the key
  Assert<NotAny<IPlaceAutocompleteVueComponentExpose['placeAutocompletePromise']>>,
  Assert<Extends<IPlaceAutocompleteVueComponentExpose['placeAutocompletePromise'], PlacePromise>>,
  Assert<NotAny<ReturnType<typeof usePlaceAutocompletePromise>>>,
  Assert<Extends<ReturnType<typeof usePlaceAutocompletePromise>, PlacePromise>>,
  Assert<Extends<PlacePromise, ReturnType<typeof usePlaceAutocompletePromise>>>,
  Assert<NotAny<PlaceKeyPromise>>,
  Assert<Extends<PlaceKeyPromise, PlacePromise>>,
];

// googleMapsApiInitializer
export type InitializerChecks = [
  Assert<NotAny<typeof googleMapsApiInitializer>>,
  Assert<Extends<typeof googleMapsApiInitializer, (options: ILoadPluginOptions) => void>>,
];
`;

function normalize(fileName: string): string {
  return resolve(fileName).split(sep).join('/').toLowerCase();
}

function isInside(root: string, fileName: string): boolean {
  const rel = relative(root, resolve(fileName));

  return rel !== '' && !rel.startsWith('..') && !resolve(rel).startsWith('..');
}

function createConsumerProgram() {
  const sources = new Map<string, string>();
  for (const subpath of SUPPORTED_PUBLIC_SUBPATHS) {
    const name = subpath === '.' ? 'root' : subpath.slice(2);
    sources.set(
      resolve(consumerRoot, `${name}.ts`),
      consumerSubpathSource(subpath),
    );
  }
  sources.set(resolve(consumerRoot, 'assertions.ts'), ANY_ASSERTIONS_SOURCE);
  const virtualFiles = new Map(
    [...sources].map(([fileName, source]) => [normalize(fileName), source]),
  );

  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    strict: true,
    skipLibCheck: false,
    noEmit: true,
    jsx: ts.JsxEmit.Preserve,
    esModuleInterop: true,
    types: ['google.maps'],
    typeRoots: [resolve(packageRoot, 'node_modules', '@types')],
  };

  const host = ts.createCompilerHost(options, true);
  const fileExists = host.fileExists.bind(host);
  const readFile = host.readFile.bind(host);
  const getSourceFile = host.getSourceFile.bind(host);
  host.fileExists = (fileName) =>
    virtualFiles.has(normalize(fileName)) || fileExists(fileName);
  host.readFile = (fileName) =>
    virtualFiles.get(normalize(fileName)) ?? readFile(fileName);
  host.getSourceFile = (fileName, languageVersion, ...rest) => {
    const virtualSource = virtualFiles.get(normalize(fileName));

    return virtualSource === undefined
      ? getSourceFile(fileName, languageVersion, ...rest)
      : ts.createSourceFile(fileName, virtualSource, languageVersion, true);
  };

  return ts.createProgram({ rootNames: [...sources.keys()], options, host });
}

describe('v3 published type declarations', () => {
  it('type-check for a strict consumer with skipLibCheck disabled', () => {
    expect(
      existsSync(resolve(declarationsRoot, 'src', 'main.d.ts')),
      'dist/types is missing: run `pnpm run --filter @gmap-vue/v3 build` first',
    ).toBe(true);

    const program = createConsumerProgram();

    const ownFiles = program
      .getSourceFiles()
      .filter(
        (sourceFile) =>
          isInside(declarationsRoot, sourceFile.fileName) ||
          isInside(consumerRoot, sourceFile.fileName),
      );

    // Guard against a vacuous pass: every public entry must have been loaded.
    const loaded = new Set(ownFiles.map((file) => normalize(file.fileName)));
    for (const entry of [
      'src/main.d.ts',
      'src/components/index.d.ts',
      'src/composables/index.d.ts',
      'src/keys/index.d.ts',
      'src/interfaces/index.d.ts',
      'src/types/index.d.ts',
    ]) {
      expect(
        loaded.has(normalize(resolve(declarationsRoot, entry))),
        entry,
      ).toBe(true);
    }

    // Check the whole program, then keep only our own diagnostics. Checking
    // just our files is not enough: errors from merged declarations (such as
    // the global Window augmentation) are attached to the files that the
    // checker visits first, e.g. lib.dom.d.ts, and would otherwise be missed.
    const diagnostics = [
      ...program.getOptionsDiagnostics(),
      ...program.getGlobalDiagnostics(),
      ...program.getSyntacticDiagnostics(),
      ...program.getSemanticDiagnostics(),
    ].filter(
      (diagnostic) =>
        diagnostic.file !== undefined &&
        (isInside(declarationsRoot, diagnostic.file.fileName) ||
          isInside(consumerRoot, diagnostic.file.fileName)),
    );

    const report = ts.formatDiagnostics(diagnostics, {
      getCanonicalFileName: (fileName) => fileName,
      getCurrentDirectory: () => packageRoot,
      getNewLine: () => '\n',
    });

    expect(report).toBe('');
  }, 120_000);
});
