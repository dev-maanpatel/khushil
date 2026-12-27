import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useApi, type Features, type Prediction, type Schema } from "./api";

type State = {
  dark: boolean; toggleTheme: () => void; schema?: Schema; schemaError?: Error; reloadSchema: () => void;
  /** Current patient record. Held in memory only: closing or refreshing the page forgets it. */
  record: Features; setRecord: (f: Features) => void; model: string; setModel: (m: string) => void; prediction?: Prediction; setPrediction: (p?: Prediction) => void;
};
const Ctx = createContext<State>(null!);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [record, setRecord] = useState<Features>({});
  const [chosen, setModel] = useState("");
  const [prediction, setPrediction] = useState<Prediction>();
  const { data: schema, error, reload } = useApi<Schema>("/schema");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("renalai-theme", dark ? "dark" : "light");
  }, [dark]);
  return (
    <Ctx.Provider value={{ dark, toggleTheme: () => setDark((d) => !d), schema, schemaError: error, reloadSchema: reload, record, setRecord, model: chosen || schema?.selected || "", setModel, prediction, setPrediction }}>
      {children}
    </Ctx.Provider>
  );
}
