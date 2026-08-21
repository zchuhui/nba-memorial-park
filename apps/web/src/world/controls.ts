export type MovementDirection = "forward" | "backward" | "left" | "right";

const movementState: Record<MovementDirection, boolean> = {
  forward: false,
  backward: false,
  left: false,
  right: false,
};

export function setMovement(direction: MovementDirection, active: boolean): void {
  movementState[direction] = active;
}

export function getMovement(): Readonly<Record<MovementDirection, boolean>> {
  return movementState;
}

export function resetMovement(): void {
  for (const direction of Object.keys(movementState) as MovementDirection[]) {
    movementState[direction] = false;
  }
}
