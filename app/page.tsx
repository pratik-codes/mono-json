import { Suspense } from "react";
import MonoJsonApp from "@/components/MonoJsonApp";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <MonoJsonApp />
    </Suspense>
  );
}
