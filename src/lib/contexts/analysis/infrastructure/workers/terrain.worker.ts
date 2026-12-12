import { projectHeatmap, type TerrainInput } from '../../domain/terrain/analyze';
self.onmessage = ({ data }: MessageEvent<TerrainInput>) => self.postMessage(projectHeatmap(data));
