import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon, type IconName } from './ui';

export function ShareDestination({ label, accessibilityLabel, icon, color = '#353535', instagram, disabled, onPress }: {
  label: string; accessibilityLabel?: string; icon: IconName; color?: string; instagram?: boolean; disabled: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ width: 74, paddingTop: 16, paddingBottom: 14, alignItems: 'center', gap: 8, opacity: pressed || disabled ? .55 : 1 })}>
    <View style={{ width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color }}>
      {instagram && <LinearGradient colors={['#7232bd', '#c32aa3', '#f46f30', '#ffdc80']} start={{ x: .7, y: 0 }} end={{ x: .2, y: 1 }} style={StyleSheet.absoluteFill} />}
      <Icon name={icon} size={30} color="#fff" />
    </View><Text style={{ color: '#fff', fontSize: 11, fontWeight: '500' }}>{label}</Text>
  </Pressable>;
}
