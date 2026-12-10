import { useInfiniteQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { Segmented } from "../../lib/components/Segmented";
import {
  actaLine,
  actaTitle,
  correctionLine,
  correctionTitle,
  CORRECTION_STATUS,
  documentSections,
  fetchActas,
  fetchCorrections,
  fetchSignedMarks,
  markHow,
  markName,
  markSections,
  markTime,
  todayDate,
  type Acta,
  type DocumentIcon,
  type DocumentItem,
  type Page,
} from "../../lib/signatures";
import { fonts, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

type Tab = "documents" | "marks";

const TABS = [
  { value: "documents", label: "Documentos" },
  { value: "marks", label: "Marcas" },
] as const satisfies readonly { value: Tab; label: string }[];

function back() {
  router.back();
}

function usePages<T>(session: WorkerSession | null, name: string, fetch: (session: WorkerSession, page: number) => Promise<Page<T>>) {
  return useInfiniteQuery({
    queryKey: ["signatures", name, session?.slug, session?.token],
    queryFn: ({ pageParam }) => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetch(session, pageParam);
    },
    initialPageParam: 1,
    getNextPageParam: (last: Page<T>) => last.nextPage ?? undefined,
    enabled: session !== null,
    retry: false,
  });
}

function openActaDetail(acta: Acta) {
  router.push({
    pathname: "/signatures/[id]",
    params: { id: acta.id, title: actaTitle(acta), folio: acta.folio, signedAt: acta.signedAt, method: acta.method, traced: acta.traced ? "1" : "0", verificationCode: acta.verificationCode },
  });
}

const TILE: Record<DocumentIcon, IconName> = { signature: ICONS.signature, calendar: ICONS.calendar, document: ICONS.document, clock: ICONS.clock };

/** The kind of a document, at the start of its row, in the company's soft tone. */
function KindTile({ icon }: { icon: DocumentIcon }) {
  const theme = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: theme.soft }]}>
      <Icon name={TILE[icon]} color={theme.onSoft} size={20} />
    </View>
  );
}

function DocumentRow({ item, first }: { item: DocumentItem; first: boolean }) {
  const theme = useTheme();
  if (item.kind === "acta") {
    const { acta } = item;
    const title = actaTitle(acta);
    const { icon, line } = actaLine(acta);
    return (
      <ListRow
        first={first}
        title={title}
        subtitle={line}
        leading={<KindTile icon={icon} />}
        accessibilityLabel={`${title}, ${line}`}
        trailing={<Icon name={ICONS.chevron} color={theme.ink3} size={16} />}
        onPress={() => {
          openActaDetail(acta);
        }}
      />
    );
  }
  const status = CORRECTION_STATUS[item.correction.status];
  return (
    <ListRow
      first={first}
      title={correctionTitle(item.correction)}
      subtitle={correctionLine(item.correction)}
      leading={<KindTile icon="clock" />}
      trailing={status === undefined ? undefined : <Badge label={status.label} tone={status.tone} />}
    />
  );
}

function Empty({ text }: { text: string }) {
  const theme = useTheme();
  return <Text style={[styles.empty, { color: theme.mutedForeground }]}>{text}</Text>;
}

function Documents({ session }: { session: WorkerSession }) {
  const actas = usePages(session, "actas", fetchActas);
  const corrections = usePages(session, "corrections", fetchCorrections);
  if (actas.data === undefined || corrections.data === undefined) {
    return <LoadState error={actas.error ?? corrections.error} onRetry={() => void Promise.all([actas.refetch(), corrections.refetch()])} />;
  }
  const sections = documentSections(actas.data.pages.flatMap((page) => page.items), corrections.data.pages.flatMap((page) => page.items));
  const more = actas.hasNextPage || corrections.hasNextPage;
  if (sections.length === 0) return <Empty text="Aún no ha firmado documentos con este teléfono." />;
  return (
    <View style={styles.list}>
      {sections.map((section) => (
        <ListGroup key={section.title} title={section.title}>
          {section.items.map((item, index) => (
            <DocumentRow key={item.kind === "acta" ? item.acta.id : item.correction.id} item={item} first={index === 0} />
          ))}
        </ListGroup>
      ))}
      {more ? (
        <Button
          kind="plain"
          title="Ver más"
          onPress={() => {
            if (actas.hasNextPage) void actas.fetchNextPage();
            if (corrections.hasNextPage) void corrections.fetchNextPage();
          }}
        />
      ) : null}
    </View>
  );
}

function Marks({ session }: { session: WorkerSession }) {
  const theme = useTheme();
  const marks = usePages(session, "marks", fetchSignedMarks);
  if (marks.data === undefined) return <LoadState error={marks.error} onRetry={() => void marks.refetch()} />;
  const today = todayDate(new Date());
  const sections = markSections(marks.data.pages.flatMap((page) => page.items), today);
  if (sections.length === 0) return <Empty text="Aún no tiene marcas firmadas con este teléfono." />;
  return (
    <View style={styles.list}>
      {sections.map((section) => (
        <ListGroup key={section.title} title={section.title}>
          {section.items.map((mark, index) => (
            <ListRow
              key={mark.id}
              first={index === 0}
              title={markName(mark)}
              subtitle={markHow(mark, today)}
              trailing={<Text style={[styles.time, { color: theme.mutedForeground }]}>{markTime(mark)}</Text>}
            />
          ))}
        </ListGroup>
      ))}
      {marks.hasNextPage ? <Button kind="plain" title="Ver más" onPress={() => void marks.fetchNextPage()} /> : null}
    </View>
  );
}

/** «Mis firmas»: what the person signed with the key of this phone, the documents and the marks. */
export default function SignaturesScreen() {
  const session = useSession((state) => state.session);
  const [tab, setTab] = useState<Tab>("documents");

  return (
    <Screen title="Mis firmas" subtitle="Lo que firmó con la llave de este teléfono." onBack={back}>
      <Segmented options={TABS} value={tab} onChange={setTab} />
      {session === null ? null : tab === "documents" ? <Documents session={session} /> : <Marks session={session} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 18 },
  tile: { width: 38, height: 38, borderRadius: Platform.OS === "android" ? 19 : 10, alignItems: "center", justifyContent: "center" },
  empty: { fontSize: 15, lineHeight: 21, fontWeight: "400", textAlign: "center", marginTop: spacing.lg },
  time: { fontSize: 17, fontFamily: fonts.regular, fontVariant: ["tabular-nums"] },
});
