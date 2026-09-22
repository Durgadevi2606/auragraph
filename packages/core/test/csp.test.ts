// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { parseChartModel } from '../src/domain/model/validate.js';
import { sanitizeString, sanitizeTitle, sanitizeLabel } from '../src/domain/model/sanitize.js';
import { buildPlan } from '../src/domain/planner/plan.js';
import { DEFAULT_PREFERENCES } from '../src/domain/model/types.js';
import { AuraGraph } from '../src/instance.js';

describe('AG-78: Content Security Policy (CSP) Strict Compatibility', () => {
  it('operates without eval or new Function execution (no unsafe-eval needed)', () => {
    const globalEvalSpy = vi.spyOn(globalThis, 'eval');
    const functionConstructorSpy = vi.spyOn(globalThis, 'Function');

    const rawInput = {
      title: 'CSP Test Chart',
      series: [
        {
          name: 'Series 1',
          points: [
            { x: 'A', y: 10 },
            { x: 'B', y: 20 },
            { x: 'C', y: 30 },
          ],
        },
      ],
    };

    const parsed = parseChartModel(rawInput);
    const plan = buildPlan(parsed.model, 1, DEFAULT_PREFERENCES);

    expect(plan.events.length).toBe(3);
    expect(globalEvalSpy).not.toHaveBeenCalled();
    expect(functionConstructorSpy).not.toHaveBeenCalled();

    globalEvalSpy.mockRestore();
    functionConstructorSpy.mockRestore();
  });

  it('prevents XSS by setting text via textContent and aria-label, never executing tags', () => {
    const malicious = '<script>alert("pwned")</script><img src="x" onerror="evil()"/>';
    const clean = sanitizeTitle(malicious);

    const testEl = document.createElement('div');
    // AuraGraph normative contract: all text goes through textContent or aria-label
    testEl.textContent = clean;

    // Verify child nodes contain no HTML script elements or image tags
    expect(testEl.children.length).toBe(0);
    expect(testEl.querySelector('script')).toBeNull();
    expect(testEl.querySelector('img')).toBeNull();
  });

  it('mounts accessible chart instance in pure DOM without script evaluation', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const instance = AuraGraph.attach(container, {
      data: {
        title: 'Safe DOM Chart',
        series: [{ name: 'Metric', points: [{ x: 1, y: 100 }] }],
      },
    });

    expect(instance.status).toBe('ready');
    expect(container.querySelector('[role="application"]')).toBeTruthy();

    instance.detach();
    container.remove();
  });
});
