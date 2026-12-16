// @vitest-environment node
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { describe, expect, it } from 'vitest';
import { useComponentPromiseFactory } from '../src/composables';

/**
 * On the server the setup runs and nothing is unmounted, so a component must
 * not register anything: the factory behaves as it did before components got
 * their own promise.
 */
describe('component promises on the server', () => {
  it('has no window in this environment', () => {
    expect(typeof window).toBe('undefined');
  });

  it('does not keep a registration for the components that are rendered', async () => {
    const key = 'ssr-key';
    const promises: unknown[] = [];
    const Probe = defineComponent({
      setup() {
        promises.push(useComponentPromiseFactory<string>(key).promise);

        return () => h('div');
      },
    });

    for (let round = 0; round < 50; round += 1) {
      await renderToString(
        createSSRApp({ render: () => h('div', [h(Probe), h(Probe)]) }),
      );
    }

    // with a registration the next component would get a promise of its own
    expect(promises).toHaveLength(100);
    expect(new Set(promises).size).toBe(1);
  });
});
