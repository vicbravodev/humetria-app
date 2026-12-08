import { useState } from "react";
import { RefreshControl } from "react-native";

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

/** Pull to reload, in the company's color. */
export function PullRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const theme = useTheme();
  const { refreshing, pull } = usePull(onRefresh);
  return <RefreshControl refreshing={refreshing} onRefresh={pull} tintColor={theme.primary} colors={[theme.primary]} progressBackgroundColor={theme.card} />;
}
