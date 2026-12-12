import { analyzeTerrain, type TerrainInput } from '../../domain/terrain/analyze';
self.onmessage = ({ data }: MessageEvent<TerrainInput>) => self.postMessage(analyzeTerrain(data));
