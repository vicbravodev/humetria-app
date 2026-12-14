import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useOnboarding } from "../../hooks/use-onboarding";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { LoadState } from "../../lib/components/LoadState";
import { RadioPills } from "../../lib/components/RadioPills";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { errorMessage } from "../../lib/error-messages";
import { useFlash } from "../../lib/flash";
import { saveData, type Onboarding } from "../../lib/onboarding";
import { curpGender, dataOf, draftOf, type DataDraft } from "../../lib/onboarding-form";
import { useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";
import { BeneficiariesFields } from "./beneficiaries-fields";

const ANSWERS = [
  { value: "yes", label: "Sí, es correcto" },
  { value: "no", label: "No" },
] satisfies { value: "yes" | "no"; label: string }[];

function GenderCheck({ draft, error, onChange }: { draft: DataDraft; error: string | undefined; onChange: (gender: "yes" | "no") => void }) {
  const theme = useTheme();
  const gender = curpGender(draft.curp);
  if (gender === null) return null;
  return (
    <View testID="curp-gender" style={[styles.box, { backgroundColor: theme.card }, Platform.OS === "android" ? null : { borderWidth: 1, borderColor: theme.border }]}>
      <Text style={[styles.body, { color: theme.foreground }]}>{`Su CURP dice que su sexo es ${gender}.`}</Text>
      <RadioPills options={ANSWERS} value={draft.gender} onChange={onChange} />
      <Text style={[styles.hint, { color: theme.mutedForeground }]}>Si no lo es, Recursos Humanos lo corrige con usted.</Text>
      {error === undefined ? null : <Text style={[styles.hint, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

function DataForm({ session, onboarding }: { session: WorkerSession; onboarding: Onboarding }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const [draft, setDraft] = useState(() => draftOf(onboarding));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function set<K extends keyof DataDraft>(key: K, value: DataDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await saveData(session, dataOf(draft), setSession);
      if (result.kind === "refused") {
        setErrors(result.fields);
        setNotice("Revise lo que está marcado en rojo.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
      useFlash.getState().show({ title: "Datos guardados", body: "Recursos Humanos los usa para su contrato." });
      router.back();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Sus datos" onClose={() => {
      router.back();
    }}>
      <Text style={[styles.body, { color: theme.mutedForeground }]}>La ley los pide para su contrato (art. 25). Puede guardarlos aunque falte alguno.</Text>
      <TextField label="CURP" capitals maxLength={18} value={draft.curp} error={errors["curp"]} onChange={(value) => {
        set("curp", value);
      }} />
      <GenderCheck draft={draft} error={errors["gender_confirmed"]} onChange={(value) => {
        set("gender", value);
      }} />
      <TextField label="RFC con homoclave" capitals maxLength={13} value={draft.rfc} error={errors["rfc"]} onChange={(value) => {
        set("rfc", value);
      }} />
      <TextField label="Número de seguridad social (NSS)" numeric maxLength={11} value={draft.nss} error={errors["nss"]} onChange={(value) => {
        set("nss", value);
      }} />
      <View style={styles.group}>
        <Text style={[styles.label, { color: theme.mutedForeground }]}>Estado civil</Text>
        <RadioPills options={onboarding.maritalStatuses} value={draft.maritalStatus} onChange={(value) => {
          set("maritalStatus", value);
        }} />
        {errors["marital_status"] === undefined ? null : <Text style={[styles.hint, { color: theme.danger }]}>{errors["marital_status"]}</Text>}
      </View>
      <TextField label="Nacionalidad" value={draft.nationality} error={errors["nationality"]} onChange={(value) => {
        set("nationality", value);
      }} />
      <TextField label="Domicilio" multiline value={draft.address} error={errors["address"]} onChange={(value) => {
        set("address", value);
      }} />
      <BeneficiariesFields rows={draft.beneficiaries} errors={errors} onChange={(rows) => {
        set("beneficiaries", rows);
      }} />
      {notice === null ? null : <Text accessibilityRole="alert" style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text>}
      <Button title="Guardar" disabled={busy} onPress={() => void save()} />
    </Sheet>
  );
}

/** «Sus datos»: what the contract needs of the person and who their beneficiaries are, saved in one go. */
export default function DataScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useOnboarding(session);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <DataForm session={session} onboarding={data} />;
}

const styles = StyleSheet.create({
  body: { fontSize: 16, fontWeight: "400", lineHeight: 22 },
  hint: { fontSize: 14, fontWeight: "400" },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: 16 },
  group: { gap: 8 },
  box: { padding: 14, borderRadius: 20, gap: 10 },
  notice: { fontSize: 15, fontWeight: "500", padding: 12, borderRadius: 16, overflow: "hidden" },
});
