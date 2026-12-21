<div class="page-header">
    <h2><i class="fa fa-bolt fa-fw" aria-hidden="true"></i> FetchQuest</h2>
</div>

<form class="fetchquest-settings" method="post" action="<?= $this->url->href('SettingsController', 'save', array('plugin' => 'FetchQuest')) ?>" autocomplete="off">
    <?= $this->form->csrf() ?>

    <fieldset>
        <legend><?= t('Prefetch cache window') ?></legend>
        <p class="form-help"><?= t('Prefetching itself always stays on. These two numbers only control how many hovered pages it holds and for how long before a swap needs a fresh fetch.') ?></p>

        <label for="fetchquest-held"><?= t('Pages held at once') ?></label>
        <input type="number" id="fetchquest-held" name="held" value="<?= (int) $held ?>" min="<?= (int) $min_held ?>" max="<?= (int) $max_held ?>" required>
        <p class="form-help"><?= t('Between %d and %d. Default: %d.', $min_held, $max_held, 5) ?></p>

        <label for="fetchquest-lifetime"><?= t('Seconds a held page stays usable') ?></label>
        <input type="number" id="fetchquest-lifetime" name="lifetime_s" value="<?= (int) $lifetime_s ?>" min="<?= (int) $min_lifetime_s ?>" max="<?= (int) $max_lifetime_s ?>" required>
        <p class="form-help"><?= t('Between %d and %d seconds. Default: %d.', $min_lifetime_s, $max_lifetime_s, 30) ?></p>
    </fieldset>

    <div class="form-actions">
        <button type="submit" class="btn btn-blue"><?= t('Save') ?></button>
    </div>
</form>
