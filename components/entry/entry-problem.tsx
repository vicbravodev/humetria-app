import { StyleSheet, Text } from "react-native";

import { fonts, useTheme } from "../../lib/tokens";

/** What failed, said in the page, beside the step that failed. */
export function EntryProblem({ problem }: { problem: string | null }) {
  const theme = useTheme();
  if (problem === null) return null;
  return (
    <Text accessibilityRole="alert" style={[styles.problem, { color: theme.danger, backgroundColor: theme.dangerBackground }]}>
      {problem}
    </Text>
  );
}

const styles = StyleSheet.create({
  problem: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular, padding: 14, borderRadius: 18, overflow: "hidden" },
});
