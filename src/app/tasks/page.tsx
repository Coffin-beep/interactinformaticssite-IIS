import type { Metadata } from "next";
import { TaskCatalog } from "@/components/tasks/task-catalog";
import { listTasks } from "@/lib/tasks/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Каталог заданий",
  description: "Каталог задач для подготовки к ЕГЭ по информатике: поиск по официальному и внутреннему номеру, теме и уровню сложности.",
};

export default async function TasksPage() {
  const initialData = await listTasks({ page: 1, limit: 12 });
  return (
    <main id="main-content">
      <TaskCatalog initialData={initialData} />
    </main>
  );
}
