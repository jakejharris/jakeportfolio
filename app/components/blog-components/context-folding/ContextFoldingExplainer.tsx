'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { RopePhaseSphereScene } from './RopePhaseSphereScene';
import { TwinDeletionCloudScene } from './TwinDeletionCloudScene';
import { VramSlabReplayScene } from './VramSlabReplayScene';
import { useExplainerTheme } from './theme';
import { paletteCssVars, useExplainerStyles } from './styles';

export type ExplainerSceneId = 'phase' | 'witness' | 'slab';

const SCENE_TABS: readonly { id: ExplainerSceneId; num: string; title: string }[] = [
  { id: 'phase', num: '01', title: 'RoPE Phase Sphere' },
  { id: 'witness', num: '02', title: 'L0 Twin-Deletion & CF-Witness' },
  { id: 'slab', num: '03', title: '12.5% VRAM Slab & Replay' },
];

/**
 * Drop-in zero-required-props interactive 3D explainer for Context Folding v10.
 * Compatible with jakeportfolio's `_type: "interactiveComponent"` registry.
 */
export function ContextFoldingExplainer() {
  useExplainerStyles();
  const palette = useExplainerTheme();
  const [activeScene, setActiveScene] = useState<ExplainerSceneId>('phase');
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % SCENE_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + SCENE_TABS.length) % SCENE_TABS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = SCENE_TABS.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    setActiveScene(SCENE_TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div
      className="cf-exp-root"
      style={paletteCssVars(palette)}
      data-testid="context-folding-explainer"
    >
      <div className="cf-exp-tabs" role="tablist" aria-label="Context Folding interactive scenes">
        {SCENE_TABS.map((tab, idx) => {
          const isSelected = activeScene === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              className="cf-exp-tab"
              onClick={() => setActiveScene(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              <span className="cf-exp-tab-num cf-exp-mono">Scene {tab.num}</span>
              <span className="cf-exp-tab-name">{tab.title}</span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel-${activeScene}`}
        aria-labelledby={`${baseId}-tab-${activeScene}`}
        tabIndex={0}
        style={{ borderTop: 0 }}
      >
        {activeScene === 'phase' && <RopePhaseSphereScene />}
        {activeScene === 'witness' && <TwinDeletionCloudScene />}
        {activeScene === 'slab' && <VramSlabReplayScene />}
      </div>
    </div>
  );
}

export default ContextFoldingExplainer;
