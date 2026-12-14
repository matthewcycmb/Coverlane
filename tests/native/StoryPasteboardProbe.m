#import <UIKit/UIKit.h>
#import "InstagramStories.h"

// Standalone simulator harness compiled with the actual patched RNShare source.
// React conversions are identity conversions for these already-normalized inputs;
// the production asset/attribution/pasteboard implementation is unchanged.
@implementation RCTConvert
+ (NSString *)NSString:(id)value { return value; }
+ (NSURL *)NSURL:(id)value { return [NSURL URLWithString:value]; }
@end

@interface StoryPasteboardProbe : UIResponder <UIApplicationDelegate>
@property(nonatomic, strong) UIWindow *window;
@end
@implementation StoryPasteboardProbe
static BOOL sameImage(NSData *actual, NSData *expected) {
  UIImage *a = [UIImage imageWithData:actual], *e = [UIImage imageWithData:expected];
  if (!a || !e || CGImageGetWidth(a.CGImage) != CGImageGetWidth(e.CGImage) || CGImageGetHeight(a.CGImage) != CGImageGetHeight(e.CGImage)) return NO;
  NSData *pixelsA = CFBridgingRelease(CGDataProviderCopyData(CGImageGetDataProvider(a.CGImage)));
  NSData *pixelsE = CFBridgingRelease(CGDataProviderCopyData(CGImageGetDataProvider(e.CGImage)));
  return [pixelsA isEqual:pixelsE];
}
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
  self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
  UIViewController *view = [UIViewController new]; view.view.backgroundColor = UIColor.blackColor;
  self.window.rootViewController = view; [self.window makeKeyAndVisible];
  dispatch_async(dispatch_get_main_queue(), ^{
    NSArray *args = NSProcessInfo.processInfo.arguments;
    NSUInteger index = [args indexOfObject:@"--target-url"];
    NSString *url = index != NSNotFound && args.count > index + 1 ? args[index + 1] : @"https://coverlane.app/artist/__.nove/?view=songs";
    NSURL *document = [NSFileManager.defaultManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    NSURL *imageFile = [document URLByAppendingPathComponent:@"fixture.png"];
    UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:CGSizeMake(4, 4)];
    NSData *png = [renderer PNGDataWithActions:^(UIGraphicsImageRendererContext *context) {
      [UIColor.blueColor setFill]; [context fillRect:CGRectMake(0, 0, 4, 4)];
    }];
    [png writeToURL:imageFile atomically:YES];
    NSMutableDictionary *share = [@{ @"appId": @"1842997200311623", @"backgroundImage": imageFile.absoluteString,
      @"stickerImage": imageFile.absoluteString, @"attributionURL": url, @"linkUrl": url, @"linkText": @"Listen on Coverlane" } mutableCopy];
    BOOL video = [args containsObject:@"--video"];
    NSData *clip = nil;
    if (video) {
      NSURL *videoFile = [NSBundle.mainBundle URLForResource:@"fixture" withExtension:@"mp4"];
      clip = [NSData dataWithContentsOfURL:videoFile];
      [share removeObjectForKey:@"backgroundImage"]; share[@"backgroundVideo"] = videoFile.absoluteString;
    }
    [[InstagramStories new] shareSingle:share reject:^(NSString *code, NSString *message, NSError *error) {
      [@{ @"error": message ?: @"Share rejected" } writeToURL:[document URLByAppendingPathComponent:@"rejected.plist"] atomically:YES];
    } resolve:^(id result) {
      UIPasteboard *pasteboard = UIPasteboard.generalPasteboard;
      NSDictionary *item = pasteboard.items.firstObject;
      BOOL assets = sameImage(item[@"com.instagram.sharedSticker.stickerImage"], png) &&
        (video ? [item[@"com.instagram.sharedSticker.backgroundVideo"] isEqual:clip] : sameImage(item[@"com.instagram.sharedSticker.backgroundImage"], png));
      BOOL link = [pasteboard.string isEqual:url] && [pasteboard.URL.absoluteString isEqual:url];
      NSDictionary *report = @{ @"expectedURL": url, @"string": pasteboard.string ?: @"", @"URL": pasteboard.URL.absoluteString ?: @"",
        @"assetsPreserved": @(assets), @"itemCount": @(pasteboard.numberOfItems), @"pasteableLink": @(link), @"video": @(video) };
      NSData *json = [NSJSONSerialization dataWithJSONObject:report options:NSJSONWritingPrettyPrinted error:nil];
      [json writeToURL:[document URLByAppendingPathComponent:@"pasteboard-report.json"] atomically:YES];
      UILabel *label = [[UILabel alloc] initWithFrame:CGRectMake(20, 100, 300, 200)];
      label.text = assets && link ? @"Native Story pasteboard passed" : @"Native Story pasteboard failed";
      label.textColor = UIColor.whiteColor; label.numberOfLines = 0; [view.view addSubview:label];
    }];
  });
  return YES;
}
@end
int main(int argc, char *argv[]) { @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass(StoryPasteboardProbe.class)); } }
