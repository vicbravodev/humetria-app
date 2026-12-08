import { useState } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";

import { useTheme } from "../tokens";

/** The pull's state: spinning from the pull until the page's answer is back, even when it failed. */
export function usePull(onRefresh: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  function pull() {
    setRefreshing(true);
    onRefresh()
      .catch(() => undefined)
      .finally(() => {
        setRefreshing(false);
      });
  }
  return { refreshing, pull };
}

type PullRefreshProps = Omit<RefreshControlProps, "refreshing" | "onRefresh"> & { onRefresh: () => Promise<unknown> };

/**
 * Pull to reload, in the company's color. On Android the scroll view puts itself inside this control (with its style and
 * its children): they pass through, or the page is blank.
 */
export function PullRefresh({ onRefresh, ...passed }: PullRefreshProps) {
  const theme = useTheme();
  const { refreshing, pull } = usePull(onRefresh);
  return <RefreshControl {...passed} refreshing={refreshing} onRefresh={pull} tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card} />;
}
