import { ActivityIndicator, Image, ImageStyle, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useDbImage } from '../db/images';
import { useT } from '../i18n';
import { colors, radius } from '@quiz/theme';

type Props = {
  imageId: number | null | undefined;
  alt?: string | null;
  style?: ImageStyle & ViewStyle;
  /** Maksymalna wysokość — duże grafiki są skalowane z zachowaniem proporcji */
  maxHeight?: number;
  fixedSize?: number; // kwadrat o stałym boku (miniatury, ikony)
};

export function DbImage({ imageId, alt, style, maxHeight = 320, fixedSize }: Props) {
  const t = useT();
  const { image, loading } = useDbImage(imageId);
  if (imageId == null) return null;

  const box: ImageStyle & ViewStyle = fixedSize
    ? { width: fixedSize, height: fixedSize }
    : { width: '100%', aspectRatio: image?.width && image?.height ? image.width / image.height : 4 / 3, maxHeight };

  if (loading) {
    return (
      <View style={[styles.box, box, style, styles.center]}>
        <ActivityIndicator color={colors.textDim} />
      </View>
    );
  }
  if (!image) {
    return (
      <View style={[styles.box, box, style, styles.center]}>
        <Text style={styles.missing}>{t('common.missingImage')}</Text>
      </View>
    );
  }
  const imageStyle = [styles.img, fixedSize != null && { backgroundColor: 'transparent' }, box, style];
  if ('xml' in image) {
    return (
      <View style={[imageStyle, styles.svg]} accessible accessibilityRole="image" accessibilityLabel={alt ?? undefined}>
        <SvgXml
          xml={image.xml}
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          fallback={<Text style={styles.missing}>{t('common.missingImage')}</Text>}
        />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: image.uri }}
      style={imageStyle}
      resizeMode="contain"
      accessible
      accessibilityLabel={alt ?? undefined}
    />
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.panelAlt, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border },
  img: { backgroundColor: '#fff', borderRadius: radius.control },
  svg: { overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  missing: { color: colors.textDim, fontSize: 12 },
});
