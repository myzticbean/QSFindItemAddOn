# Contributing to Shop Search AddOn

If you have experience in making bukkit/spigot plugins, you can contribute to the Shop Search AddOn codebase. 
Just make a fork and then make a pull request when you're done. 
Please try to follow the [Google Java Style](https://google.github.io/styleguide/javaguide.html), or just try to copy the style of code found in the class you're editing.
But, please don't increase the plugin version number.

### How to compile?

**Requirements**
1. Java 25 JDK in PATH
2. Git
3. Maven

**Compiling from source**
```shell
git clone https://github.com/myzticbean/QSFindItemAddOn.git
cd QSFindItemAddOn/
mvn clean install
```

### After making a Fork
1. Please create your own sub-branch before adding your changes.
2. Sub-branch naming convention:
   1. If it's a new feature you are implementing, name should be `feature/<your feature name>` without the `<>`. 
   2. If it's a bug you're fixing, name should be `issuefix/<issue number>` without the `<>`.

### Opening the pull request
1. Start your sub-branch from `snapshot/v2.0`, not `master`.
2. Set the pull request's base branch to `snapshot/v2.0`. GitHub preselects `master`, which only takes full releases, so a check fails there. If you already opened it against `master`, click **Edit** next to the title and change the base branch.
3. Tests run on every pull request into `snapshot/v2.0`. If it's your first contribution, a maintainer has to start them.

Once merged, your change goes out in a beta first, then in the next full release.
