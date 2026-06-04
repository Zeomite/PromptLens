import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/prompts")({
  component: PromptsLayout,
});

function PromptsLayout() {
  return <Outlet />;
}
