# frozen_string_literal: true

require 'json'
require 'base64'
require 'digest/sha2'
Sketchup.require 'arqon/builder'

module Areabranca
  module Arqon
    def self.inspect_selection
      model = Sketchup.active_model
      entity = (model.selection.to_a + Array(model.active_path).reverse).find do |candidate|
        candidate.attribute_dictionary(DICTIONARY, false)
      end
      return UI.messagebox('Select an imported Arqon group or component first.') unless entity

      lines = []
      entity.attribute_dictionary(DICTIONARY).each_pair { |key, value| lines << "#{key}   #{value}" }
      UI.messagebox("Arqon · Source properties (metres)\n\n" + lines.join("\n"))
    end

    def self.open_import
      return @dialog.bring_to_front if @dialog&.visible?

      path = UI.openpanel('Import Arqon', nil, 'Arqon (*.arq)|*.arq||')
      return unless path

      bytes = File.binread(path, 262_145)
      raise 'Choose a complete .arq file up to 256 KiB.' if !bytes || bytes.bytesize > 262_144
      model = Sketchup.active_model
      digest = Digest::SHA256.hexdigest(bytes)
      dialog = UI::HtmlDialog.new(dialog_title: 'Arqon · Import', width: 520, height: 720,
                                  resizable: true, style: UI::HtmlDialog::STYLE_DIALOG)
      @dialog = dialog
      dialog.set_file(File.join(__dir__, 'review.html'))
      dialog.add_action_callback('ready') do |_context|
        dialog.execute_script("prepare('#{Base64.strict_encode64(bytes)}')")
      end
      done = false
      dialog.add_action_callback('insert') do |_context, payload|
        next if done

        begin
          raise 'Reopen the importer in the intended model.' unless model == Sketchup.active_model
          raise 'Import exceeds 16 MiB. Use a smaller project.' if payload.bytesize > 16_777_216

          root = Builder.new(model, digest).import(JSON.parse(payload))
          done = true
          dialog.close
          model.selection.clear
          model.selection.add(root)
          model.active_view.zoom(root)
        rescue StandardError => e
          dialog.close
          UI.messagebox((done ? 'Imported. View update failed. ' : 'Import failed. ') + e.message)
        end
      end
      dialog.set_on_closed { @dialog = nil if @dialog == dialog }
      dialog.show
    rescue StandardError => e
      UI.messagebox("Arqon · #{e.message}")
    end

    unless file_loaded?(__FILE__)
      menu = UI.menu('Extensions').add_submenu('Arqon')
      menu.add_item('Import .arq…') { open_import }
      menu.add_item('Inspect selection') { inspect_selection }
      file_loaded(__FILE__)
    end
  end
end
