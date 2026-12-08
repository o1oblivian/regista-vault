import type { Href } from 'expo-router';

/** The slice of the expo-router `router` this needs, so it can be tested without the router. */
export interface AddFlowNav {
  canDismiss(): boolean;
  dismissAll(): void;
  push(href: Href): void;
}

/**
 * Ends the Add flow once an item or document is saved. Add, the item form and the setup screen are all modals
 * stacked over the tabs, and going back one step from the last of them would land on the Add search again. This
 * closes the whole stack so the person is back where they started, and can then open `then` (for example the
 * item they just saved) with the tabs underneath it.
 */
export function leaveAddFlow(nav: AddFlowNav, then?: Href): void {
  if (nav.canDismiss()) nav.dismissAll();
  if (then !== undefined) nav.push(then);
}
