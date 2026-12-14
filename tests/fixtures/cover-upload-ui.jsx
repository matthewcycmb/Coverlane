import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PaletteProvider } from '../../src/lib/theme';
import { CoverUploadsProvider } from '../../src/lib/cover-uploads';
import UploadCover from '../../src/app/upload-cover';
import CoverUploads from '../../src/app/cover-uploads';
import ShareSong from '../../src/app/share-song';
import { CoverReadyNotice } from '../../src/components/CoverReadyNotice';
import { useFixture } from './cover-upload-state';
import { Text, View } from 'react-native';
export function SongShareSheet({track}){return <View><Text>Ready to share: {track.title}</Text></View>;}
function Screens(){const state=useFixture();return <>{state.route==='/upload-cover'?<UploadCover/>:state.route==='/cover-uploads'?<CoverUploads/>:state.route==='/share-song'?<ShareSong/>:<Text>Creator studio</Text>}<CoverReadyNotice/></>;}
export default function Fixture(){return <SafeAreaProvider><PaletteProvider><CoverUploadsProvider><Screens/></CoverUploadsProvider></PaletteProvider></SafeAreaProvider>;}
