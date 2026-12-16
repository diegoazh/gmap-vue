import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import {
  getGoogleMapsApiPromiseOrReject,
  GOOGLE_MAPS_API_UNAVAILABLE_MESSAGE,
  hasBeenReported,
  rejectComponentPromise,
} from '../src/composables/component-failure';
import type { PromiseDeferred } from '../src/interfaces';

describe('component failure helpers', () => {
  let reject: ReturnType<typeof vi.fn>;
  let deferred: PromiseDeferred<unknown>;
  let consoleError: MockInstance;

  beforeEach(() => {
    reject = vi.fn();
    deferred = { resolve: undefined, reject };
    consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('rejectComponentPromise', () => {
    it('should reject with the same error and log its message', () => {
      // given
      const error = new Error('original');

      // when
      rejectComponentPromise(deferred, error);

      // then
      expect(reject).toHaveBeenCalledWith(error);
      expect(consoleError).toHaveBeenCalledWith('original');
    });

    it('should wrap a reason that is not an Error and keep it as cause', () => {
      // when
      rejectComponentPromise(deferred, 'plain');

      // then
      const [wrapped] = reject.mock.calls[0] as [Error & { cause?: unknown }];
      expect(wrapped).toBeInstanceOf(Error);
      expect(wrapped.name).toBe('Error');
      expect(wrapped.message).toBe('plain');
      expect(wrapped.cause).toBe('plain');
      expect(consoleError).toHaveBeenCalledWith('plain');
    });

    it('should only log when the deferred has no reject function', () => {
      // given
      deferred.reject = undefined;

      // when / then
      expect(() => {
        rejectComponentPromise(deferred, new Error('no reject'));
      }).not.toThrow();
      expect(consoleError).toHaveBeenCalledWith('no reject');
    });
  });

  describe('getGoogleMapsApiPromiseOrReject', () => {
    it('should return the loader promise without rejecting', () => {
      // given
      const loader = Promise.resolve({});

      // when
      const result = getGoogleMapsApiPromiseOrReject(deferred, () => loader);

      // then
      expect(result).toBe(loader);
      expect(reject).not.toHaveBeenCalled();
      expect(consoleError).not.toHaveBeenCalled();
    });

    it('should reject when the loader promise is missing', () => {
      // when
      const result = getGoogleMapsApiPromiseOrReject(deferred, () => undefined);

      // then
      expect(result).toBeUndefined();
      expect(reject).toHaveBeenCalledTimes(1);
      expect((reject.mock.calls[0] as [Error])[0].message).toBe(
        GOOGLE_MAPS_API_UNAVAILABLE_MESSAGE,
      );
      expect(consoleError).toHaveBeenCalledWith(
        GOOGLE_MAPS_API_UNAVAILABLE_MESSAGE,
      );
    });

    it('should reject with the original error when getting the loader throws', () => {
      // given
      const error = new Error('inject failed');

      // when
      const result = getGoogleMapsApiPromiseOrReject(deferred, () => {
        throw error;
      });

      // then
      expect(result).toBeUndefined();
      expect(reject).toHaveBeenCalledWith(error);
    });
  });

  describe('failures that were already reported', () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);

    const makePromise = () => {
      const pair: PromiseDeferred<unknown> = {
        resolve: undefined,
        reject: undefined,
      };
      const promise = new Promise((resolve, rejectFn) => {
        pair.resolve = resolve;
        pair.reject = rejectFn;
      });
      return { pair, promise };
    };

    beforeEach(() => {
      unhandled.length = 0;
      process.on('unhandledRejection', onUnhandled);
    });

    afterEach(() => {
      process.off('unhandledRejection', onUnhandled);
    });

    it('should report a failure the first time and mark it as reported', async () => {
      // given
      const error = new Error('first time');
      const { pair, promise } = makePromise();
      expect(hasBeenReported(error)).toBe(false);

      // when
      rejectComponentPromise(pair, error, promise);
      await new Promise((resolve) => setTimeout(resolve, 20));

      // then
      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(hasBeenReported(error)).toBe(true);
      expect(unhandled).toEqual([error]);
    });

    it('should reject with the same error without logging or an unhandled rejection when it was reported before', async () => {
      // given
      const error = new Error('inherited');
      const first = makePromise();
      const second = makePromise();
      first.promise.catch(() => undefined);
      rejectComponentPromise(first.pair, error, first.promise);
      consoleError.mockClear();

      // when
      rejectComponentPromise(second.pair, error, second.promise);
      await new Promise((resolve) => setTimeout(resolve, 20));

      // then
      expect(consoleError).not.toHaveBeenCalled();
      expect(unhandled).toHaveLength(0);
      await expect(second.promise).rejects.toBe(error);
    });

    it('should report every wrapped non-Error reason because each wrapper is a new error', () => {
      // given
      const first = makePromise();
      const second = makePromise();
      first.promise.catch(() => undefined);
      second.promise.catch(() => undefined);

      // when
      rejectComponentPromise(first.pair, 'same text', first.promise);
      rejectComponentPromise(second.pair, 'same text', second.promise);

      // then
      expect(consoleError).toHaveBeenCalledTimes(2);
    });
  });
});
