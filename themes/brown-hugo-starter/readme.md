Designed by Studio Rainwater. Developed by Elizabeth Yalkut.

# Google Analytics

Set up a Google Analytics 4 property in the BUL account, and get the tag: `G-XXXXXXXXX`. In `hugo.toml`, add the following:

```
[services]
  [services.googleAnalytics]
    id = 'G-XXXXXXXXX'
    respectDoNotTrack = true
```

Replace the placeholder value. Analytics should work automatically.