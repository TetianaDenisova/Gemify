import { LinearGradient } from "expo-linear-gradient";
import { Asset } from "expo-asset";
import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type {
  ImageSourcePropType,
  ImageURISource,
  LayoutChangeEvent,
  StyleProp,
  ViewStyle,
} from "react-native";
import {
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { colors } from "@/theme/colors";

export type JourneyMapLayout = {
  imageHeight: number;
  imageWidth: number;
  visibleImageLeft: number;
  visibleImageRight: number;
};

export type JourneyMapScrollProps = {
  children?: ReactNode | ((layout: JourneyMapLayout) => ReactNode);
  /** Enables/disables dragging without removing the map. */
  enabled?: boolean;
  /**
   * Relative Y (0–1 of the map) to bring into view on open, e.g. the active
   * milestone. Without it the map opens at the bottom, where the road begins.
   */
  focusY?: number;
  /** Optional minimum rendered map height, used when dense overlays need room. */
  minImageHeight?: number;
  showAtmosphere?: boolean;
  source: ImageSourcePropType;
  style?: StyleProp<ViewStyle>;
};

/** Where the focused point lands, as a share of the viewport height. */
const FOCUS_VIEWPORT_RATIO = 0.6;

type ViewportSize = {
  height: number;
  width: number;
};

export function JourneyMapScroll({
  children,
  enabled = true,
  focusY,
  minImageHeight = 0,
  showAtmosphere = true,
  source,
  style,
}: JourneyMapScrollProps) {
  const scrollViewRef = useRef<ScrollView>(null);
  const [viewport, setViewport] = useState<ViewportSize>({
    height: 0,
    width: 0,
  });
  // Registry lookup + candidate scan only when the source changes, not per render.
  const intrinsicSize = useMemo(() => {
    const asset = typeof source === "number" ? Asset.fromModule(source) : null;
    const sourceCandidates = Array.isArray(source) ? source : [source];
    const sourceWithDimensions = sourceCandidates.find(
      (candidate): candidate is ImageURISource =>
        typeof candidate !== "number" &&
        typeof candidate?.width === "number" &&
        typeof candidate?.height === "number",
    );
    return {
      height: asset?.height ?? sourceWithDimensions?.height ?? null,
      width: asset?.width ?? sourceWithDimensions?.width ?? null,
    };
  }, [source]);
  const assetWidth = intrinsicSize.width ?? viewport.width;
  const assetHeight = intrinsicSize.height ?? viewport.height;
  const coverScale =
    viewport.width > 0 && viewport.height > 0
      ? Math.max(
          viewport.width / Math.max(assetWidth, 1),
          viewport.height / Math.max(assetHeight, 1),
        )
      : 0;
  const minHeightScale =
    minImageHeight > 0 ? minImageHeight / Math.max(assetHeight, 1) : 0;
  const imageScale = Math.max(coverScale, minHeightScale);
  const imageWidth = assetWidth * imageScale;
  const imageHeight = assetHeight * imageScale;
  const imageLeft = (viewport.width - imageWidth) / 2;
  const visibleImageLeft = Math.max(0, -imageLeft);
  const visibleImageRight = Math.min(imageWidth, viewport.width - imageLeft);
  // Stable identity so memoized overlay children can bail out between renders.
  const layout: JourneyMapLayout = useMemo(
    () => ({ imageHeight, imageWidth, visibleImageLeft, visibleImageRight }),
    [imageHeight, imageWidth, visibleImageLeft, visibleImageRight],
  );
  const overlay = typeof children === "function" ? children(layout) : children;

  useEffect(() => {
    if (viewport.height === 0 || imageHeight === 0) {
      return;
    }

    const maxScroll = Math.max(imageHeight - viewport.height, 0);
    // The focus sits a little below the middle, so the card drawn above a
    // milestone fits on screen too.
    const target =
      focusY === undefined
        ? maxScroll
        : focusY * imageHeight - viewport.height * FOCUS_VIEWPORT_RATIO;
    scrollViewRef.current?.scrollTo({
      animated: false,
      y: Math.min(Math.max(target, 0), maxScroll),
    });
  }, [focusY, imageHeight, viewport.height]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { height, width } = event.nativeEvent.layout;

    setViewport((current) =>
      current.height === height && current.width === width
        ? current
        : { height, width },
    );
  };

  return (
    <View onLayout={handleLayout} style={[styles.container, style]}>
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.scrollContent,
          { minHeight: viewport.height },
        ]}
        overScrollMode="never"
        ref={scrollViewRef}
        scrollEnabled={enabled}
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
      >
        <View style={{ width: viewport.width, height: imageHeight }}>
          <Image
            contentFit="contain"
            source={source}
            style={{
              height: imageHeight,
              left: imageLeft,
              position: "absolute",
              top: 0,
              width: imageWidth,
            }}
          />

          <View
            style={{
              height: imageHeight,
              left: imageLeft,
              pointerEvents: "box-none",
              position: "absolute",
              top: 0,
              width: imageWidth,
            }}
          >
            {overlay}
          </View>
        </View>
      </ScrollView>

      {showAtmosphere ? (
        <LinearGradient
          colors={[
            colors.overlayDark,
            colors.transparent,
            colors.overlayLight,
            colors.overlayDark,
          ]}
          locations={[0, 0.28, 0.72, 1]}
          style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    overflow: "hidden",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    justifyContent: "center",
  },
});
