import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { FacilityScene, type FacilityDynamicState, type FacilitySceneCallbacks } from './FacilityScene.ts';

interface Props {
  dynamicState: FacilityDynamicState;
  callbacks: FacilitySceneCallbacks;
}

export function PhaserFacilityView({ dynamicState, callbacks }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<FacilityScene | null>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new FacilityScene();
    sceneRef.current = scene;

    const wrappedCallbacks: FacilitySceneCallbacks = {
      onInteractChallenge: (id) => callbacksRef.current.onInteractChallenge(id),
      onUseElevator: (ch) => callbacksRef.current.onUseElevator(ch),
      onInteractGateMinigame: (gateId) => callbacksRef.current.onInteractGateMinigame?.(gateId),
      onCheckpoint: (x, y, r) => callbacksRef.current.onCheckpoint(x, y, r),
      onOpenSettings: () => callbacksRef.current.onOpenSettings(),
      onNearbyPromptChange: (p) => callbacksRef.current.onNearbyPromptChange(p),
      onPlayerPositionChange: (x, y, r) => callbacksRef.current.onPlayerPositionChange(x, y, r),
    };

    scene.initData(dynamicState, wrappedCallbacks);

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: containerRef.current,
      width: containerRef.current.clientWidth || 1280,
      height: containerRef.current.clientHeight || 720,
      backgroundColor: '#020408',
      banner: false,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [scene],
      audio: { noAudio: true },
    });

    gameRef.current = game;

    return () => {
      game.destroy(true);
      gameRef.current = null;
      sceneRef.current = null;
    };
    // Intentionally initialize Phaser once; sector switches handled via syncDynamicState
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.syncDynamicState(dynamicState);
    }
  }, [dynamicState]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative overflow-hidden bg-[#020408] select-none"
      aria-label="Chronosphere 2.5D Facility Viewport"
    />
  );
}
