<li <?= $this->app->checkMenuSelection('SettingsController', '', 'FetchQuest') ?>>
    <?= $this->url->link('FetchQuest', 'SettingsController', 'index', array('plugin' => 'FetchQuest')) ?>
</li>
