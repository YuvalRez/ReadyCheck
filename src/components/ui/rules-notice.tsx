export function RulesNotice({ feature }: { feature: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-danger/30 bg-danger/10 px-5 py-4"
    >
      <p className="text-sm font-medium text-danger">
        Can&apos;t load {feature}
      </p>
      <p className="mt-1 text-sm text-muted">
        Firestore is denying reads, which almost always means the deployed rules
        are out of date. Publish the current{" "}
        <code className="rounded bg-surface-2 px-1 py-0.5 text-xs">
          firestore.rules
        </code>{" "}
        to this project, then reload this page.
      </p>
    </div>
  );
}
