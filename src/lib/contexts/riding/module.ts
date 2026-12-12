import { SaveSession } from './application/use-cases/SaveSession';

type SaveSessionRegistrar = Readonly<{
	bindSaveSession(factory: typeof SaveSession): void;
}>;

export function register(container: SaveSessionRegistrar): void {
	container.bindSaveSession(SaveSession);
}
