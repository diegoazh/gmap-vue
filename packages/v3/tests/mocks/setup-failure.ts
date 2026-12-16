import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component, ComponentInstance } from 'vue';
import * as composables from '../../src/composables';
import { googleMock } from './global.mock';

export type Outcome =
  | { status: 'resolved'; value: unknown }
  | { status: 'rejected'; error: Error & { cause?: unknown } }
  | { status: 'pending' };

/**
 * Observes a promise without leaving it unhandled. A promise that never
 * settles is reported as `pending` instead of hanging the test.
 */
export const outcomeOf = (
  promise: Promise<unknown>,
  waitMs = 30,
): Promise<Outcome> =>
  Promise.race([
    promise.then(
      (value): Outcome => ({ status: 'resolved', value }),
      (error: unknown): Outcome => ({
        status: 'rejected',
        error: error as Error & { cause?: unknown },
      }),
    ),
    new Promise<Outcome>((resolve) => {
      setTimeout(() => {
        resolve({ status: 'pending' });
      }, waitMs);
    }),
  ]);

/** Lets promises and the Node `unhandledRejection` detection run. */
export const settle = async (): Promise<void> => {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 20));
};

/**
 * Collects the unhandled rejections into `sink` and keeps the test runner from
 * failing on them, because some failures are reported globally on purpose.
 * Returns the function that restores the previous listeners.
 */
export const captureUnhandledRejections = (sink: unknown[]): (() => void) => {
  const previous = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  const listener = (reason: unknown) => sink.push(reason);
  process.on('unhandledRejection', listener);

  return () => {
    process.off('unhandledRejection', listener);
    for (const original of previous) {
      process.on('unhandledRejection', original);
    }
  };
};

/** A rejected promise that does not count as unhandled by itself. */
export const rejectedPromise = (reason: unknown): Promise<never> => {
  // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
  const promise = Promise.reject(reason);
  promise.catch(() => undefined);
  return promise;
};

export interface SetupFailureCase {
  /** the exposed promise name, eg: `circleShapePromise` */
  exposedPromise: string;
  /** the prop that holds the custom key, eg: `circleKey` */
  keyProp: string;
  /** how the setup is reached: through a parent map promise or the API loader */
  source: 'map' | 'loader';
  /** component to mount */
  component: unknown;
  /** use when the component has no template of its own */
  template?: string;
  /** extra props to mount with */
  props?: Record<string, unknown>;
  /** props whose watchers await the promise: changing them must be safe */
  watchedProps?: Record<string, unknown>;
  /** exposed methods that await the promise: they must be safe */
  methods?: string[];
  /** forces a re-render after the failure (onUpdated hooks) */
  forceUpdate?: boolean;
  /** false when the component never calls `google.maps.importLibrary` */
  usesImportLibrary?: boolean;
}

type Mounted = ReturnType<typeof mount>;

/**
 * Behaviour shared by every component whose promise must settle when setup
 * fails. Call it inside the `describe` of the component spec.
 */
export function describeSetupFailure(testCase: SetupFailureCase): void {
  describe('when the setup fails', () => {
    const unhandled: unknown[] = [];
    let stopCapture: () => void;
    let consoleError: ReturnType<typeof vi.spyOn>;
    let counter = 0;

    const failWith = (reason: unknown): void => {
      if (testCase.source === 'map') {
        vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
          () =>
            ({
              exposed: { mapPromise: rejectedPromise(reason) },
            }) as unknown as ComponentInstance<unknown>,
        );
      } else {
        vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
          rejectedPromise(reason),
        );
      }
    };

    const succeedAtSource = (): void => {
      const { Map } = googleMock.maps.importLibrary();
      if (testCase.source === 'map') {
        vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
          () =>
            ({
              exposed: { mapPromise: Promise.resolve(new Map()) },
            }) as unknown as ComponentInstance<unknown>,
        );
      } else {
        vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue(
          {},
        );
      }
    };

    const mountComponent = (extra: Record<string, unknown> = {}): Mounted => {
      counter += 1;
      const component = testCase.component as Component;
      const target = testCase.template
        ? { ...component, template: testCase.template }
        : component;
      // `mount` infers `any` for the component generics of a runtime component
      // eslint-disable-next-line @typescript-eslint/no-unsafe-return
      return mount(target, {
        props: {
          ...testCase.props,
          [testCase.keyProp]: `setup-failure-${testCase.exposedPromise}-${String(counter)}`,
          ...extra,
        },
      });
    };

    const promiseOf = (wrapper: Mounted): Promise<unknown> =>
      (
        wrapper.getCurrentComponent().exposed as Record<
          string,
          Promise<unknown>
        >
      )[testCase.exposedPromise];

    beforeEach(() => {
      unhandled.length = 0;
      stopCapture = captureUnhandledRejections(unhandled);
      consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      vi.stubGlobal('google', googleMock);
      vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
        load: { key: 'abc', mapId: 'test' },
      });
    });

    afterEach(async () => {
      // failures reported globally raise their unhandled rejection a tick later
      await settle();
      stopCapture();
    });

    it('should reject the promise with the original error and log its message', async () => {
      // given
      const original = new Error('the original failure');
      failWith(original);
      const wrapper = mountComponent();

      // when
      const outcome = await outcomeOf(promiseOf(wrapper));

      // then
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error).toBe(original);
      expect(consoleError).toHaveBeenCalledWith('the original failure');
      wrapper.unmount();
    });

    it('should wrap a non-Error reason into an Error keeping it as cause', async () => {
      // given
      failWith('plain string failure');
      const wrapper = mountComponent();

      // when
      const outcome = await outcomeOf(promiseOf(wrapper));

      // then
      expect(outcome.status).toBe('rejected');
      const { error } = outcome as { error: Error & { cause?: unknown } };
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe('plain string failure');
      expect(error.cause).toBe('plain string failure');
      expect(consoleError).toHaveBeenCalledWith('plain string failure');
      wrapper.unmount();
    });

    it('should complete the cleanup on unmount without throwing or extra unhandled rejections', async () => {
      // given
      failWith(new Error('cleanup failure'));
      const wrapper = mountComponent();
      await outcomeOf(promiseOf(wrapper));
      await settle();
      unhandled.length = 0;
      const promise = promiseOf(wrapper);
      const key = (wrapper.props() as Record<string, unknown>)[
        testCase.keyProp
      ] as string;

      // when
      wrapper.unmount();
      await settle();

      // then
      expect(unhandled).toHaveLength(0);
      // the key was released: it has a new promise now
      expect(composables.useComponentPromiseFactory(key).promise).not.toBe(
        promise,
      );
    });

    if (testCase.watchedProps) {
      it('should not cause unhandled rejections when a watched prop changes after the failure', async () => {
        // given
        failWith(new Error('watcher failure'));
        const wrapper = mountComponent();
        await outcomeOf(promiseOf(wrapper));
        await settle();
        unhandled.length = 0;
        (consoleError as ReturnType<typeof vi.fn>).mockClear();

        // when
        for (const [prop, value] of Object.entries(
          testCase.watchedProps ?? {},
        )) {
          await wrapper.setProps({ [prop]: value });
        }
        await settle();

        // then
        expect(unhandled).toHaveLength(0);
        expect(consoleError).not.toHaveBeenCalled();
        wrapper.unmount();
      });
    }

    if (testCase.methods?.length) {
      it('should keep the exposed methods safe after the failure', async () => {
        // given
        failWith(new Error('method failure'));
        const wrapper = mountComponent();
        await outcomeOf(promiseOf(wrapper));
        await settle();
        unhandled.length = 0;
        (consoleError as ReturnType<typeof vi.fn>).mockClear();
        const exposed = wrapper.getCurrentComponent().exposed as Record<
          string,
          (...args: unknown[]) => unknown
        >;

        // when
        const results = await Promise.all(
          (testCase.methods ?? []).map((method) =>
            outcomeOf(Promise.resolve().then(() => exposed[method](1, 1))),
          ),
        );
        await settle();

        // then
        for (const result of results) {
          expect(result.status).not.toBe('rejected');
        }
        expect(consoleError).not.toHaveBeenCalled();
        expect(unhandled).toHaveLength(0);
        wrapper.unmount();
      });
    }

    if (testCase.forceUpdate) {
      it('should not cause unhandled rejections when the component updates after the failure', async () => {
        // given
        failWith(new Error('update failure'));
        const wrapper = mountComponent();
        await outcomeOf(promiseOf(wrapper));
        await settle();
        unhandled.length = 0;

        // when
        wrapper.getCurrentComponent().proxy?.$forceUpdate();
        await settle();

        // then
        expect(unhandled).toHaveLength(0);
        wrapper.unmount();
      });
    }

    if (testCase.usesImportLibrary !== false) {
      it('should reject with the original error when loading the Google Maps library fails', async () => {
        // given
        succeedAtSource();
        const libraryError = new Error('importLibrary failed');
        vi.stubGlobal('google', {
          ...googleMock,
          maps: {
            ...googleMock.maps,
            importLibrary: vi.fn(() => Promise.reject(libraryError)),
          },
        });
        const wrapper = mountComponent();

        // when
        const outcome = await outcomeOf(promiseOf(wrapper));

        // then
        expect(outcome.status).toBe('rejected');
        expect((outcome as { error: Error }).error).toBe(libraryError);
        expect(consoleError).toHaveBeenCalledWith('importLibrary failed');
        wrapper.unmount();
      });
    }

    if (testCase.source === 'map') {
      it('should reject when the map resolves without an instance', async () => {
        // given
        vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
          () =>
            ({
              exposed: { mapPromise: Promise.resolve(undefined) },
            }) as unknown as ComponentInstance<unknown>,
        );
        const wrapper = mountComponent();

        // when
        const outcome = await outcomeOf(promiseOf(wrapper));

        // then
        expect(outcome.status).toBe('rejected');
        const { message } = (outcome as { error: Error }).error;
        expect(message).toMatch(/map instance is not defined/i);
        expect(consoleError).toHaveBeenCalledWith(message);
        wrapper.unmount();
      });
    } else {
      it('should reject when the API loader is not available', async () => {
        // given
        vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
          undefined,
        );
        const wrapper = mountComponent();

        // when
        const outcome = await outcomeOf(promiseOf(wrapper));

        // then
        expect(outcome.status).toBe('rejected');
        const { message } = (outcome as { error: Error }).error;
        expect(message).toContain('GmapVue');
        expect(consoleError).toHaveBeenCalledWith(message);
        wrapper.unmount();
      });
    }

    it('should keep resolving the promise when nothing fails', async () => {
      // given
      vi.restoreAllMocks();
      consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      vi.stubGlobal('google', googleMock);
      vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
        load: { key: 'abc', mapId: 'test' },
      });
      succeedAtSource();
      const wrapper = mountComponent();

      // when
      const outcome = await outcomeOf(promiseOf(wrapper));

      // then
      expect(outcome.status).toBe('resolved');
      expect(consoleError).not.toHaveBeenCalled();
      wrapper.unmount();
    });
  });
}
