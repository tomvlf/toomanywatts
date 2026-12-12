import { projectHeatmap, type TerrainInput } from '../../domain/terrain/analyze';
/** Send the heatmap page a bounded grid rather than cloning the full path back to the UI. */
self.onmessage = ({ data }: MessageEvent<TerrainInput>) => self.postMessage(projectHeatmap(data));
